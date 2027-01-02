import { Contract, ethers } from 'ethers'
import artifacts from '@/lib/create2/artifacts/deposit-evm.json'
import {
  getEvmProvider,
  isEvmAddress,
  normalizeEvmPrivateKey,
} from '@/lib/create2/evm-provider'

const ERC20_ABI = [
  'function balanceOf(address account) view returns (uint256)',
]

function normalizeSaltBytes32(salt: string): string {
  const raw = String(salt || '').trim()
  if (!raw) throw new Error('missing deposit salt')
  const hex = raw.startsWith('0x') ? raw.slice(2) : raw
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(`invalid deposit salt (want 32 bytes): ${raw}`)
  }
  return `0x${hex.toLowerCase()}`
}

export async function evmContractHasBytecode(params: {
  chainId: number
  network: number
  address: string
}): Promise<boolean> {
  const provider = await getEvmProvider(params.chainId, params.network === 1)
  const code = await provider.getCode(params.address)
  return Boolean(code && code !== '0x')
}

async function walletFor(params: {
  chainId: number
  network: number
  privateKey: string
}) {
  const provider = await getEvmProvider(params.chainId, params.network === 1)
  return new ethers.Wallet(normalizeEvmPrivateKey(params.privateKey), provider)
}

export async function callDeployDepositEvm(params: {
  network: number
  chainId: number
  privateKey: string
  factoryAddress: string
  salt: string
  depositAddress: string
}): Promise<{ txId: string | null; alreadyDeployed: boolean }> {
  if (!isEvmAddress(params.factoryAddress) || !isEvmAddress(params.depositAddress)) {
    throw new Error('invalid EVM factory or deposit address')
  }
  const already = await evmContractHasBytecode({
    chainId: params.chainId,
    network: params.network,
    address: params.depositAddress,
  })
  if (already) {
    return { txId: null, alreadyDeployed: true }
  }

  const wallet = await walletFor(params)
  const factory = new Contract(params.factoryAddress, artifacts.DepositFactory.abi, wallet)
  const tx = await factory.deployDeposit(normalizeSaltBytes32(params.salt))
  await tx.wait()
  const codeOk = await evmContractHasBytecode({
    chainId: params.chainId,
    network: params.network,
    address: params.depositAddress,
  })
  if (!codeOk) {
    throw new Error(
      `deployDeposit tx ${tx.hash} confirmed but deposit ${params.depositAddress} still has no bytecode`
    )
  }
  return { txId: String(tx.hash), alreadyDeployed: false }
}

export async function callSweepTokenEvm(params: {
  network: number
  chainId: number
  privateKey: string
  depositAddress: string
  tokenAddress: string
  amount?: bigint | number | string
}): Promise<{ txId: string; skippedEmpty: boolean }> {
  const codeOk = await evmContractHasBytecode({
    chainId: params.chainId,
    network: params.network,
    address: params.depositAddress,
  })
  if (!codeOk) {
    throw new Error(`deposit ${params.depositAddress} has no bytecode — deployDeposit first`)
  }

  const provider = await getEvmProvider(params.chainId, params.network === 1)
  const token = new Contract(params.tokenAddress, ERC20_ABI, provider)
  const bal = BigInt(await token.balanceOf(params.depositAddress))
  if (bal <= BigInt(0)) {
    return { txId: '', skippedEmpty: true }
  }

  const wallet = await walletFor(params)
  const receiver = new Contract(params.depositAddress, artifacts.DepositReceiver.abi, wallet)
  const amount =
    params.amount === undefined || params.amount === null || params.amount === ''
      ? 0
      : params.amount
  try {
    const tx = await receiver.sweepToken(params.tokenAddress, amount)
    await tx.wait()
    return { txId: String(tx.hash), skippedEmpty: false }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    if (/bad amount/i.test(message)) {
      const again = BigInt(await token.balanceOf(params.depositAddress))
      if (again <= BigInt(0)) return { txId: '', skippedEmpty: true }
    }
    throw e
  }
}

export async function callSweepNativeEvm(params: {
  network: number
  chainId: number
  privateKey: string
  depositAddress: string
  amount?: bigint | number | string
}): Promise<{ txId: string; skippedEmpty: boolean }> {
  const codeOk = await evmContractHasBytecode({
    chainId: params.chainId,
    network: params.network,
    address: params.depositAddress,
  })
  if (!codeOk) {
    throw new Error(`deposit ${params.depositAddress} has no bytecode — deployDeposit first`)
  }

  const provider = await getEvmProvider(params.chainId, params.network === 1)
  const bal = await provider.getBalance(params.depositAddress)
  if (bal <= BigInt(0)) {
    return { txId: '', skippedEmpty: true }
  }

  const wallet = await walletFor(params)
  const receiver = new Contract(params.depositAddress, artifacts.DepositReceiver.abi, wallet)
  const amount =
    params.amount === undefined || params.amount === null || params.amount === ''
      ? 0
      : params.amount
  try {
    const tx = await receiver.sweepNative(amount)
    await tx.wait()
    return { txId: String(tx.hash), skippedEmpty: false }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    if (/bad amount/i.test(message)) {
      const again = await provider.getBalance(params.depositAddress)
      if (again <= BigInt(0)) return { txId: '', skippedEmpty: true }
    }
    throw e
  }
}

export function isRetryableEvmSweepError(message: string): boolean {
  const upper = String(message || '').toUpperCase()
  return (
    upper.includes('INSUFFICIENT') ||
    upper.includes('TIMEOUT') ||
    upper.includes('NOT CONFIRMED') ||
    upper.includes('NONCE') ||
    upper.includes('REPLACEMENT') ||
    upper.includes('FEE') ||
    upper.includes('GAS')
  )
}

export function encodeDeployDepositCalldata(salt: string): string {
  const iface = new ethers.Interface(artifacts.DepositFactory.abi)
  return iface.encodeFunctionData('deployDeposit', [normalizeSaltBytes32(salt)])
}

export function encodeSweepTokenCalldata(tokenAddress: string, amount: bigint | number | string = 0): string {
  const iface = new ethers.Interface(artifacts.DepositReceiver.abi)
  return iface.encodeFunctionData('sweepToken', [tokenAddress, amount])
}

export function encodeSweepNativeCalldata(amount: bigint | number | string = 0): string {
  const iface = new ethers.Interface(artifacts.DepositReceiver.abi)
  return iface.encodeFunctionData('sweepNative', [amount])
}
