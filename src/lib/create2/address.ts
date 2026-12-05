import { getCreate2Address, keccak256, solidityPackedKeccak256, zeroPadValue } from 'ethers'
import { TronWeb } from 'tronweb'
import { CHAINS } from '@/packages/constants/blockchain/chain'

/** EIP-1167 minimal proxy bytecode around a 20-byte implementation. */
export function minimalProxyBytecode(implementationEth: string): string {
  const impl = implementationEth.replace(/^0x/i, '').toLowerCase()
  if (!/^[0-9a-f]{40}$/.test(impl)) {
    throw new Error('implementation must be a 20-byte hex address')
  }
  return `0x3d602d80600a3d3981f3363d3d373d3d3d363d73${impl}5af43d82803e903d91602b57fd5bf3`
}

export function minimalProxyInitCodeHash(implementationEth: string): string {
  return keccak256(minimalProxyBytecode(implementationEth))
}

/** Convert Tron Base58 / 41-hex to 0x-prefixed 20-byte Ethereum-form address. */
export function toEthFormAddress(address: string): string {
  const trimmed = String(address || '').trim()
  if (!trimmed) throw new Error('empty address')
  if (/^0x[0-9a-fA-F]{40}$/.test(trimmed)) return trimmed.toLowerCase()
  if (/^41[0-9a-fA-F]{40}$/.test(trimmed)) return `0x${trimmed.slice(2).toLowerCase()}`
  if (TronWeb.isAddress(trimmed)) {
    const hex = TronWeb.address.toHex(trimmed) // 41…
    return `0x${String(hex).slice(2).toLowerCase()}`
  }
  throw new Error(`unsupported address format: ${trimmed}`)
}

/** Convert 0x 20-byte address to Tron Base58. */
export function ethFormToTronBase58(ethAddress: string): string {
  const hex = ethAddress.replace(/^0x/i, '').toLowerCase()
  if (!/^[0-9a-f]{40}$/.test(hex)) throw new Error('invalid eth address')
  return TronWeb.address.fromHex(`41${hex}`)
}

export function buildDepositSalt(storeId: number, orderId: number | bigint | string): string {
  return solidityPackedKeccak256(['uint256', 'uint256'], [BigInt(storeId), BigInt(orderId)])
}

export type PredictCreate2Input = {
  factoryAddress: string
  implementationAddress: string
  salt: string
  /** CPS chain id (CHAINS.*), not EVM chain id */
  chainId: number
}

export type PredictCreate2Result = {
  salt: string
  ethAddress: string
  displayAddress: string
  initCodeHash: string
}

/**
 * Predict the CREATE2 deposit address for an EIP-1167 clone of DepositReceiver.
 * Tron uses the same 20-byte CREATE2 math; display address is Base58 `T…`.
 */
export function predictCreate2DepositAddress(input: PredictCreate2Input): PredictCreate2Result {
  const factoryEth = toEthFormAddress(input.factoryAddress)
  const implementationEth = toEthFormAddress(input.implementationAddress)
  const salt = input.salt.startsWith('0x')
    ? input.salt
    : zeroPadValue(`0x${input.salt.replace(/^0x/i, '')}`, 32)
  const initCodeHash = minimalProxyInitCodeHash(implementationEth)
  const ethAddress = getCreate2Address(factoryEth, salt, initCodeHash).toLowerCase()

  const isTron = Number(input.chainId) === CHAINS.TRON
  const displayAddress = isTron ? ethFormToTronBase58(ethAddress) : ethAddress

  return {
    salt,
    ethAddress,
    displayAddress,
    initCodeHash,
  }
}

export function isCreate2Configured(settings: {
  create2_factory_address?: string | null
  create2_implementation_address?: string | null
  create2_treasury_address?: string | null
}): boolean {
  return Boolean(
    String(settings.create2_factory_address || '').trim() &&
      String(settings.create2_implementation_address || '').trim() &&
      String(settings.create2_treasury_address || '').trim()
  )
}
