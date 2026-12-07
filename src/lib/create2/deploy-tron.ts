import { TronWeb } from 'tronweb'
import { TRON } from '@/packages/web3/chain/tron'
import { ethFormToTronBase58, toEthFormAddress } from '@/lib/create2/address'
import artifacts from '@/lib/create2/artifacts/deposit.json'

export type Create2DeployResult = {
  implementationAddress: string
  factoryAddress: string
  treasuryAddress: string
  deployerAddress: string
  receiverTxId: string
  factoryTxId: string
}

export { buildCreate2DeployPlan } from '@/lib/create2/deploy-plan'
export type { Create2DeployPlan } from '@/lib/create2/deploy-plan'

const DEPLOY_POLL_ATTEMPTS = 40
const DEPLOY_POLL_MS = 750

function toTronBase58(address: string): string {
  const trimmed = String(address || '').trim()
  if (TronWeb.isAddress(trimmed) && trimmed.startsWith('T')) return trimmed
  return ethFormToTronBase58(toEthFormAddress(trimmed))
}

function normalizeContractAddress(raw: unknown): string {
  const value = String(raw || '').trim()
  if (!value) throw new Error('missing contract address from deploy receipt')
  if (value.startsWith('T')) return value
  if (value.startsWith('41') || value.startsWith('0x')) {
    return ethFormToTronBase58(toEthFormAddress(value))
  }
  if (/^[0-9a-fA-F]{40}$/.test(value)) {
    return ethFormToTronBase58(`0x${value}`)
  }
  throw new Error(`unrecognized contract address: ${value}`)
}

function pickContractAddress(...candidates: unknown[]): string {
  for (const raw of candidates) {
    const value = String(raw || '').trim()
    if (!value) continue
    try {
      return normalizeContractAddress(value)
    } catch {
      // try next
    }
  }
  return ''
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms))
}

function formatTronBroadcastError(broadcast: {
  message?: unknown
  code?: unknown
} | null): string {
  const raw = String(broadcast?.message || broadcast?.code || 'createSmartContract broadcast failed')
  let decoded = raw
  try {
    // TronGrid often returns hex-encoded ASCII in message.
    if (/^[0-9a-fA-F]+$/.test(raw) && raw.length % 2 === 0) {
      decoded = Buffer.from(raw, 'hex').toString('utf8')
    }
  } catch {
    decoded = raw
  }
  const upper = decoded.toUpperCase()
  if (
    upper.includes('BANDWITH') ||
    upper.includes('BANDWIDTH') ||
    upper.includes('ENERGY') ||
    upper.includes('BALANCE') ||
    upper.includes('FEE')
  ) {
    return `Insufficient TRX / energy / bandwidth to deploy contracts (${decoded}). Fund the deployer wallet on Nile and retry.`
  }
  return decoded
}

async function waitForDeployReceipt(params: {
  tronWeb: TronWeb
  txId: string
  predictedAddress?: string
}): Promise<string> {
  let lastResult = ''
  for (let i = 0; i < DEPLOY_POLL_ATTEMPTS; i++) {
    if (i > 0) await sleep(DEPLOY_POLL_MS)
    try {
      const info = await params.tronWeb.trx.getTransactionInfo(params.txId)
      const result = String(info?.receipt?.result || info?.result || '').toUpperCase()
      if (result) lastResult = result
      if (result && result !== 'SUCCESS' && result !== 'DEFAULT') {
        throw new Error(`deploy tx ${params.txId} failed on-chain: ${result}`)
      }

      // Only trust an address after the receipt reports SUCCESS (or DEFAULT with contract_address).
      // Predicted addresses from createSmartContract must NOT be written before confirmation —
      // broadcast can succeed while the tx later reverts with empty bytecode at that address.
      if (result === 'SUCCESS' || (result === 'DEFAULT' && info?.contract_address)) {
        const fromReceipt = pickContractAddress(info?.contract_address)
        if (fromReceipt) return fromReceipt
        if (params.predictedAddress) {
          const codeOk = await contractHasBytecode(params.tronWeb, params.predictedAddress)
          if (codeOk) return params.predictedAddress
        }
      }
    } catch (e) {
      if (e instanceof Error && e.message.includes('failed on-chain')) throw e
      // keep polling while receipt is missing
    }
  }

  if (params.predictedAddress) {
    const codeOk = await contractHasBytecode(params.tronWeb, params.predictedAddress)
    if (codeOk) return params.predictedAddress
  }

  throw new Error(
    `deploy tx ${params.txId} broadcast OK but not confirmed on-chain` +
      (lastResult ? ` (last result=${lastResult})` : '') +
      ` — do not save predicted addresses; check Nile explorer and paste only after the contract has bytecode`
  )
}

/**
 * Full deploys expose bytecode; CREATE2 clones on Tron often only expose code_hash /
 * account.type === Contract. Accept any of those as "code present".
 */
async function contractHasBytecode(tronWeb: TronWeb, address: string): Promise<boolean> {
  try {
    const contract = (await tronWeb.trx.getContract(address)) as {
      bytecode?: string
      code_hash?: string
    } | null
    if (String(contract?.bytecode || '').trim().length > 0) return true
    if (String(contract?.code_hash || '').trim().length > 0) return true
  } catch {
    // fall through
  }
  try {
    const account = (await tronWeb.trx.getAccount(address)) as unknown as { type?: string } | null
    if (String(account?.type || '') === 'Contract') return true
  } catch {
    // ignore
  }
  return false
}

async function deployContract(params: {
  isMainnet: boolean
  privateKey: string
  abi: unknown[]
  bytecode: string
  parameters?: unknown[]
  feeLimitSun: number
}): Promise<{ address: string; txId: string }> {
  const tronWeb = await TRON.getTronClient(params.isMainnet)
  tronWeb.setPrivateKey(params.privateKey)

  const owner = tronWeb.defaultAddress.base58
  if (!owner || typeof owner !== 'string') {
    throw new Error('could not resolve deployer address from private key')
  }

  const tx = await tronWeb.transactionBuilder.createSmartContract(
    {
      abi: params.abi as never,
      bytecode: params.bytecode.replace(/^0x/i, ''),
      feeLimit: params.feeLimitSun,
      callValue: 0,
      userFeePercentage: 100,
      originEnergyLimit: 10_000_000,
      parameters: params.parameters || [],
    } as never,
    owner
  )

  const signed = await tronWeb.trx.sign(tx)
  const broadcast = await tronWeb.trx.sendRawTransaction(signed)
  if (!broadcast?.result) {
    throw new Error(formatTronBroadcastError(broadcast))
  }

  // TronWeb BroadcastReturn typing omits some fields present at runtime.
  const broadcastMeta = broadcast as {
    result?: boolean
    txid?: string
    transaction?: { txID?: string; contract_address?: string }
    contract_address?: string
    message?: unknown
    code?: unknown
  }

  const txId = String(broadcastMeta.txid || broadcastMeta.transaction?.txID || '')
  if (!txId) throw new Error('missing deploy tx id')

  // Predicted only — never save until receipt + bytecode check.
  const predictedAddress = pickContractAddress(
    (tx as { contract_address?: string }).contract_address,
    (signed as { contract_address?: string }).contract_address,
    broadcastMeta.transaction?.contract_address,
    broadcastMeta.contract_address
  )

  const contractAddress = await waitForDeployReceipt({
    tronWeb,
    txId,
    predictedAddress: predictedAddress || undefined,
  })

  const codeOk = await contractHasBytecode(tronWeb, contractAddress)
  if (!codeOk) {
    throw new Error(
      `deploy tx ${txId} reported address ${contractAddress} but bytecode is empty — not saving`
    )
  }

  return { address: contractAddress, txId }
}

/**
 * Deploy DepositReceiver implementation, then DepositFactory(implementation, treasury).
 */
export async function deployCreate2StackOnTron(params: {
  network: number
  privateKey: string
  treasuryAddress?: string
  feeLimitSun?: number
}): Promise<Create2DeployResult> {
  const isMainnet = params.network === 1
  const feeLimitSun = params.feeLimitSun ?? 150_000_000
  const tronWeb = await TRON.getTronClient(isMainnet)
  tronWeb.setPrivateKey(params.privateKey)
  const deployerAddress = String(tronWeb.defaultAddress.base58 || '')
  if (!deployerAddress) throw new Error('invalid deployer key')

  const treasuryAddress = toTronBase58(params.treasuryAddress || deployerAddress)

  const receiver = await deployContract({
    isMainnet,
    privateKey: params.privateKey,
    abi: artifacts.DepositReceiver.abi as unknown[],
    bytecode: artifacts.DepositReceiver.bytecode,
    parameters: [],
    feeLimitSun,
  })

  const factory = await deployContract({
    isMainnet,
    privateKey: params.privateKey,
    abi: artifacts.DepositFactory.abi as unknown[],
    bytecode: artifacts.DepositFactory.bytecode,
    // TronWeb expects base58 / hex addresses for constructor args.
    parameters: [receiver.address, treasuryAddress],
    feeLimitSun,
  })

  return {
    implementationAddress: receiver.address,
    factoryAddress: factory.address,
    treasuryAddress,
    deployerAddress,
    receiverTxId: receiver.txId,
    factoryTxId: factory.txId,
  }
}
