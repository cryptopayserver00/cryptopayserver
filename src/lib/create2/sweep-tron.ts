import { TronWeb } from 'tronweb'
import { TRON } from '@/packages/web3/chain/tron'
import { ethFormToTronBase58, toEthFormAddress } from '@/lib/create2/address'
import { formatTronSweepError } from '@/lib/create2/sweep-tron-helpers'

export {
  formatTronSweepError,
  isRetryableTronSweepError,
  sameTronAddress,
} from '@/lib/create2/sweep-tron-helpers'

const RECEIPT_POLL_ATTEMPTS = 40
const RECEIPT_POLL_MS = 750
const DEFAULT_FEE_LIMIT_SUN = 100_000_000

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

function toTronBase58(address: string): string {
  const trimmed = String(address || '').trim()
  if (TronWeb.isAddress(trimmed) && trimmed.startsWith('T')) return trimmed
  return ethFormToTronBase58(toEthFormAddress(trimmed))
}

function normalizeSaltBytes32(salt: string): string {
  const raw = String(salt || '').trim()
  if (!raw) throw new Error('missing deposit salt')
  const hex = raw.startsWith('0x') ? raw.slice(2) : raw
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(`invalid deposit salt (want 32 bytes): ${raw}`)
  }
  return `0x${hex.toLowerCase()}`
}

/**
 * Tron CREATE2 EIP-1167 clones often have empty `bytecode` / `abi` in wallet/node APIs
 * even when the account is a live Contract with a non-empty `code_hash`.
 * Treat any of: bytecode, code_hash, or account.type === Contract as "has code".
 */
export async function contractHasBytecode(
  tronWeb: TronWeb,
  address: string
): Promise<boolean> {
  const base58 = toTronBase58(address)
  try {
    const contract = (await tronWeb.trx.getContract(base58)) as {
      bytecode?: string
      code_hash?: string
    } | null
    if (String(contract?.bytecode || '').trim().length > 0) return true
    if (String(contract?.code_hash || '').trim().length > 0) return true
  } catch {
    // fall through to account type
  }
  try {
    const account = (await tronWeb.trx.getAccount(base58)) as unknown as { type?: string } | null
    if (String(account?.type || '') === 'Contract') return true
  } catch {
    // ignore
  }
  return false
}

async function waitForContractCode(params: {
  tronWeb: TronWeb
  address: string
  attempts?: number
  intervalMs?: number
}): Promise<boolean> {
  const attempts = params.attempts ?? 8
  const intervalMs = params.intervalMs ?? 500
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await sleep(intervalMs)
    if (await contractHasBytecode(params.tronWeb, params.address)) return true
  }
  return false
}

async function waitForTxSuccess(params: {
  tronWeb: TronWeb
  txId: string
}): Promise<void> {
  let lastResult = ''
  for (let i = 0; i < RECEIPT_POLL_ATTEMPTS; i++) {
    if (i > 0) await sleep(RECEIPT_POLL_MS)
    try {
      const info = await params.tronWeb.trx.getTransactionInfo(params.txId)
      const result = String(info?.receipt?.result || info?.result || '').toUpperCase()
      if (result) lastResult = result
      if (result === 'SUCCESS') return
      if (result && result !== 'DEFAULT') {
        throw new Error(`tx ${params.txId} failed on-chain: ${result}`)
      }
    } catch (e) {
      if (e instanceof Error && e.message.includes('failed on-chain')) throw e
    }
  }
  throw new Error(
    `tx ${params.txId} broadcast OK but not confirmed` +
      (lastResult ? ` (last result=${lastResult})` : '')
  )
}

async function triggerAndBroadcast(params: {
  isMainnet: boolean
  privateKey: string
  contractAddress: string
  functionSelector: string
  parameter: Array<{ type: string; value: string | number }>
  feeLimitSun: number
}): Promise<{ txId: string }> {
  const tronWeb = await TRON.getTronClient(params.isMainnet)
  tronWeb.setPrivateKey(params.privateKey)
  const from = String(tronWeb.defaultAddress.base58 || '')
  if (!from) throw new Error('could not resolve treasury address from private key')

  const triggered = await tronWeb.transactionBuilder.triggerSmartContract(
    toTronBase58(params.contractAddress),
    params.functionSelector,
    {
      feeLimit: params.feeLimitSun,
      callValue: 0,
    },
    params.parameter,
    from
  )

  if (!triggered?.result?.result || !triggered.transaction) {
    const msg =
      triggered?.result?.message ||
      (triggered as { message?: string })?.message ||
      'triggerSmartContract failed'
    throw new Error(formatTronSweepError({ message: msg }))
  }

  const signed = await tronWeb.trx.sign(triggered.transaction)
  const broadcast = await tronWeb.trx.sendRawTransaction(signed)
  if (!broadcast?.result) {
    throw new Error(formatTronSweepError(broadcast))
  }

  const meta = broadcast as {
    txid?: string
    transaction?: { txID?: string }
  }
  const txId = String(meta.txid || meta.transaction?.txID || '')
  if (!txId) throw new Error('missing tx id after broadcast')

  await waitForTxSuccess({ tronWeb, txId })
  return { txId }
}

/**
 * Call DepositFactory.deployDeposit(salt). Idempotent if clone already has code.
 */
export async function callDeployDeposit(params: {
  network: number
  privateKey: string
  factoryAddress: string
  salt: string
  depositAddress: string
  feeLimitSun?: number
}): Promise<{ txId: string | null; alreadyDeployed: boolean }> {
  const isMainnet = params.network === 1
  const tronWeb = await TRON.getTronClient(isMainnet)
  const deposit = toTronBase58(params.depositAddress)
  const already = await contractHasBytecode(tronWeb, deposit)
  if (already) {
    return { txId: null, alreadyDeployed: true }
  }

  const salt = normalizeSaltBytes32(params.salt)
  const { txId } = await triggerAndBroadcast({
    isMainnet,
    privateKey: params.privateKey,
    contractAddress: params.factoryAddress,
    functionSelector: 'deployDeposit(bytes32)',
    parameter: [{ type: 'bytes32', value: salt }],
    feeLimitSun: params.feeLimitSun ?? DEFAULT_FEE_LIMIT_SUN,
  })

  const codeOk = await waitForContractCode({ tronWeb, address: deposit })
  if (!codeOk) {
    throw new Error(
      `deployDeposit tx ${txId} confirmed but deposit ${deposit} is still not a Contract account`
    )
  }

  return { txId, alreadyDeployed: false }
}

async function readTrc20Balance(params: {
  tronWeb: TronWeb
  token: string
  owner: string
}): Promise<bigint | null> {
  const { tronWeb, token, owner } = params
  // TronWeb constant calls require a from/owner address; otherwise balanceOf throws
  // "owner_address isn't set" and we used to fall through into a doomed on-chain sweep.
  try {
    tronWeb.setAddress(owner)
  } catch {
    // ignore
  }

  try {
    const contract = await tronWeb.contract().at(token)
    const balRaw = await contract.balanceOf(owner).call()
    return BigInt(balRaw?.toString?.() || balRaw || 0)
  } catch {
    // fall through
  }

  try {
    const triggered = await tronWeb.transactionBuilder.triggerConstantContract(
      token,
      'balanceOf(address)',
      {},
      [{ type: 'address', value: owner }],
      owner
    )
    const hex = String(triggered?.constant_result?.[0] || '').trim()
    if (!hex) return null
    return BigInt(`0x${hex}`)
  } catch {
    return null
  }
}

/**
 * Call DepositReceiver.sweepToken(token, amount). amount=0 sweeps full balance.
 * Caller private key must control the factory treasury address.
 */
export async function callSweepToken(params: {
  network: number
  privateKey: string
  depositAddress: string
  tokenAddress: string
  amount?: bigint | number | string
  feeLimitSun?: number
}): Promise<{ txId: string; skippedEmpty: boolean }> {
  const isMainnet = params.network === 1
  const tronWeb = await TRON.getTronClient(isMainnet)
  const deposit = toTronBase58(params.depositAddress)
  const token = toTronBase58(params.tokenAddress)

  const codeOk = await contractHasBytecode(tronWeb, deposit)
  if (!codeOk) {
    throw new Error(`deposit ${deposit} has no bytecode — deployDeposit first`)
  }

  const bal = await readTrc20Balance({ tronWeb, token, owner: deposit })
  if (bal !== null && bal <= BigInt(0)) {
    return { txId: '', skippedEmpty: true }
  }

  const amount =
    params.amount === undefined || params.amount === null || params.amount === ''
      ? '0'
      : String(params.amount)

  try {
    const { txId } = await triggerAndBroadcast({
      isMainnet,
      privateKey: params.privateKey,
      contractAddress: deposit,
      functionSelector: 'sweepToken(address,uint256)',
      parameter: [
        { type: 'address', value: token },
        { type: 'uint256', value: amount },
      ],
      feeLimitSun: params.feeLimitSun ?? DEFAULT_FEE_LIMIT_SUN,
    })
    return { txId, skippedEmpty: false }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    // Empty deposit after a prior sweep: contract reverts with "bad amount".
    if (/bad amount/i.test(message) || /REVERT/i.test(message)) {
      const again = await readTrc20Balance({ tronWeb, token, owner: deposit })
      if (again !== null && again <= BigInt(0)) {
        return { txId: '', skippedEmpty: true }
      }
    }
    throw e
  }
}
