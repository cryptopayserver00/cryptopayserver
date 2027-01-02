import { Contract, ethers } from 'ethers'
import { getEvmProvider, isEvmAddress, normalizeEvmPrivateKey, sameEvmAddress } from '@/lib/create2/evm-provider'
import { WEB3 } from '@/packages/web3'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { packSafeSignatures, SAFE_TX_TYPES } from '@/lib/payout/safe-codec'

export { packSafeSignatures, SAFE_TX_TYPES }

export const SAFE_ABI = [
  'function nonce() view returns (uint256)',
  'function getThreshold() view returns (uint256)',
  'function getOwners() view returns (address[])',
  'function getTransactionHash(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address refundReceiver, uint256 _nonce) view returns (bytes32)',
  'function execTransaction(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address payable refundReceiver, bytes signatures) payable returns (bool success)',
]

export type SafeTxPayload = {
  kind: 'safe'
  safe: string
  to: string
  value: string
  data: string
  operation: number
  safeTxGas: string
  baseGas: string
  gasPrice: string
  gasToken: string
  refundReceiver: string
  nonce: string
  chainId: number
}

export type SafeMeta = {
  safe: string
  owners: string[]
  threshold: number
  nonce: string
}

const ZERO = '0x0000000000000000000000000000000000000000'

export function parseSafeTxPayload(raw: string): SafeTxPayload | null {
  try {
    const parsed = JSON.parse(raw || '{}')
    if (!parsed || parsed.kind !== 'safe') return null
    return parsed as SafeTxPayload
  } catch {
    return null
  }
}

export async function loadSafeMeta(params: {
  chainId: number
  network: number
  safeAddress: string
}): Promise<SafeMeta> {
  if (!isEvmAddress(params.safeAddress)) {
    throw new Error('Safe address must be a 0x EVM address')
  }
  const provider = await getEvmProvider(params.chainId, params.network === 1)
  const code = await provider.getCode(params.safeAddress)
  if (!code || code === '0x') {
    throw new Error('Safe address has no bytecode')
  }
  const safe = new Contract(params.safeAddress, SAFE_ABI, provider)
  const [owners, threshold, nonce] = await Promise.all([
    safe.getOwners() as Promise<string[]>,
    safe.getThreshold() as Promise<bigint>,
    safe.nonce() as Promise<bigint>,
  ])
  return {
    safe: ethers.getAddress(params.safeAddress),
    owners: owners.map((owner) => ethers.getAddress(owner)),
    threshold: Number(threshold),
    nonce: nonce.toString(),
  }
}

export async function buildSafeTxPayload(params: {
  chainId: number
  network: number
  safeAddress: string
  to: string
  value: string | bigint
  data: string
}): Promise<SafeTxPayload> {
  const meta = await loadSafeMeta(params)
  const evmChainId = WEB3.getChainIds(params.network === 1, params.chainId as CHAINS)
  return {
    kind: 'safe',
    safe: meta.safe,
    to: ethers.getAddress(params.to),
    value: BigInt(params.value).toString(),
    data: params.data || '0x',
    operation: 0,
    safeTxGas: '0',
    baseGas: '0',
    gasPrice: '0',
    gasToken: ZERO,
    refundReceiver: ZERO,
    nonce: meta.nonce,
    chainId: Number(evmChainId),
  }
}

export async function hashSafeTx(params: {
  chainId: number
  network: number
  payload: SafeTxPayload
}): Promise<string> {
  const provider = await getEvmProvider(params.chainId, params.network === 1)
  const safe = new Contract(params.payload.safe, SAFE_ABI, provider)
  return String(
    await safe.getTransactionHash(
      params.payload.to,
      params.payload.value,
      params.payload.data,
      params.payload.operation,
      params.payload.safeTxGas,
      params.payload.baseGas,
      params.payload.gasPrice,
      params.payload.gasToken,
      params.payload.refundReceiver,
      params.payload.nonce
    )
  )
}

export async function signSafeTx(params: {
  chainId: number
  network: number
  payload: SafeTxPayload
  privateKey: string
}): Promise<{ address: string; signature: string }> {
  const wallet = new ethers.Wallet(normalizeEvmPrivateKey(params.privateKey))
  const signature = await wallet.signTypedData(
    {
      chainId: params.payload.chainId,
      verifyingContract: params.payload.safe,
    },
    SAFE_TX_TYPES,
    {
      to: params.payload.to,
      value: params.payload.value,
      data: params.payload.data,
      operation: params.payload.operation,
      safeTxGas: params.payload.safeTxGas,
      baseGas: params.payload.baseGas,
      gasPrice: params.payload.gasPrice,
      gasToken: params.payload.gasToken,
      refundReceiver: params.payload.refundReceiver,
      nonce: params.payload.nonce,
    }
  )
  const recovered = ethers.verifyTypedData(
    {
      chainId: params.payload.chainId,
      verifyingContract: params.payload.safe,
    },
    SAFE_TX_TYPES,
    {
      to: params.payload.to,
      value: params.payload.value,
      data: params.payload.data,
      operation: params.payload.operation,
      safeTxGas: params.payload.safeTxGas,
      baseGas: params.payload.baseGas,
      gasPrice: params.payload.gasPrice,
      gasToken: params.payload.gasToken,
      refundReceiver: params.payload.refundReceiver,
      nonce: params.payload.nonce,
    },
    signature
  )
  const address = await wallet.getAddress()
  if (!sameEvmAddress(recovered, address)) {
    throw new Error('Safe signature recovery mismatch')
  }
  return { address, signature }
}

export async function execSafeTransaction(params: {
  chainId: number
  network: number
  payload: SafeTxPayload
  signatures: Array<{ address: string; signature: string }>
  executorPrivateKey: string
}): Promise<string> {
  const provider = await getEvmProvider(params.chainId, params.network === 1)
  const wallet = new ethers.Wallet(normalizeEvmPrivateKey(params.executorPrivateKey), provider)
  const safe = new Contract(params.payload.safe, SAFE_ABI, wallet)
  const packed = packSafeSignatures(params.signatures)
  const tx = await safe.execTransaction(
    params.payload.to,
    params.payload.value,
    params.payload.data,
    params.payload.operation,
    params.payload.safeTxGas,
    params.payload.baseGas,
    params.payload.gasPrice,
    params.payload.gasToken,
    params.payload.refundReceiver,
    packed
  )
  const receipt = await tx.wait()
  if (!receipt || receipt.status !== 1) {
    throw new Error(`Safe execTransaction failed (${tx.hash})`)
  }
  return String(tx.hash)
}

export function encodeErc20Transfer(to: string, amount: bigint): string {
  return new ethers.Interface(['function transfer(address to, uint256 amount) returns (bool)']).encodeFunctionData(
    'transfer',
    [to, amount]
  )
}
