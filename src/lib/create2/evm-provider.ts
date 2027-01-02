import type { JsonRpcProvider } from 'ethers'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { ETH } from '@/packages/web3/chain/eth'
import { BSC } from '@/packages/web3/chain/bsc'
import { ARB } from '@/packages/web3/chain/arb'
import { ARBNOVA } from '@/packages/web3/chain/arbnova'
import { AVAX } from '@/packages/web3/chain/avalanche'
import { POL } from '@/packages/web3/chain/pol'
import { BASE } from '@/packages/web3/chain/base'
import { OP } from '@/packages/web3/chain/op'

export async function getEvmProvider(
  chainId: number,
  isMainnet: boolean
): Promise<JsonRpcProvider> {
  switch (Number(chainId)) {
    case CHAINS.ETHEREUM:
      return ETH.getProvider(isMainnet)
    case CHAINS.BSC:
      return BSC.getProvider(isMainnet)
    case CHAINS.ARBITRUM:
      return ARB.getProvider(isMainnet)
    case CHAINS.ARBITRUMNOVA:
      return ARBNOVA.getProvider()
    case CHAINS.AVALANCHE:
      return AVAX.getProvider(isMainnet)
    case CHAINS.POLYGON:
      return POL.getProvider(isMainnet)
    case CHAINS.BASE:
      return BASE.getProvider(isMainnet)
    case CHAINS.OPTIMISM:
      return OP.getProvider(isMainnet)
    default:
      throw new Error(`Unsupported EVM chain_id=${chainId}`)
  }
}

export function normalizeEvmPrivateKey(privateKey: string): string {
  const raw = String(privateKey || '').trim()
  if (!raw) throw new Error('missing EVM private key')
  const hex = raw.startsWith('0x') || raw.startsWith('0X') ? raw.slice(2) : raw
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error('invalid EVM private key')
  }
  return `0x${hex.toLowerCase()}`
}

export function sameEvmAddress(a: string, b: string): boolean {
  const left = String(a || '').trim().toLowerCase()
  const right = String(b || '').trim().toLowerCase()
  return Boolean(left) && left === right
}

export function isEvmAddress(address: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(String(address || '').trim())
}
