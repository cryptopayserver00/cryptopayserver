import { ethers } from 'ethers'
import { BLOCKCHAINNAMES, CHAINIDS } from '@/packages/constants/blockchain'
import { RPC } from '../rpc'

const providerCache = new Map<CHAINIDS, ethers.JsonRpcProvider>()

const EVM_CHAIN_IDS = new Set<CHAINIDS>([
  CHAINIDS.ETHEREUM,
  CHAINIDS.ETHEREUM_SEPOLIA,
  CHAINIDS.BSC,
  CHAINIDS.BSC_TESTNET,
  CHAINIDS.ARBITRUM_ONE,
  CHAINIDS.ARBITRUM_SEPOLIA,
  CHAINIDS.ARBITRUM_NOVA,
  CHAINIDS.AVALANCHE,
  CHAINIDS.AVALANCHE_TESTNET,
  CHAINIDS.POLYGON,
  CHAINIDS.POLYGON_TESTNET,
  CHAINIDS.BASE,
  CHAINIDS.BASE_SEPOLIA,
  CHAINIDS.OPTIMISM,
  CHAINIDS.OPTIMISM_SEPOLIA,
])

export function isEvmChainIds(chainIds: CHAINIDS): boolean {
  return EVM_CHAIN_IDS.has(chainIds)
}

export async function getEvmProvider(chainIds: CHAINIDS): Promise<ethers.JsonRpcProvider> {
  const cached = providerCache.get(chainIds)
  if (cached) return cached

  const url = RPC.getRpcByChainIds(chainIds)
  const provider = new ethers.JsonRpcProvider(url, Number(chainIds), { staticNetwork: true })
  try {
    await provider._detectNetwork()
  } catch (err) {
    console.error(err)
    throw err
  }
  providerCache.set(chainIds, provider)
  return provider
}

/** EIP-55 normalize; accepts mixed/wrong checksum by lowercasing first. */
export function normalizeAddress(addr: string): string {
  const raw = String(addr || '').trim()
  if (!raw || !ethers.isAddress(raw)) {
    throw new Error(`Invalid address: ${addr}`)
  }
  return ethers.getAddress(raw.toLowerCase())
}

export function configuredErc20Tokens(chainIds: CHAINIDS): Array<{
  symbol: string
  address: string
  decimals: number
}> {
  const coins = BLOCKCHAINNAMES.find((b) => b.chainId === chainIds)?.coins || []
  return coins
    .filter((c) => !c.isMainCoin && c.contractAddress && ethers.isAddress(c.contractAddress))
    .map((c) => ({
      symbol: String(c.symbol || c.name),
      address: normalizeAddress(c.contractAddress as string),
      decimals: Number(c.decimals) || 18,
    }))
}

export function topicAddress(addr: string): string {
  return ethers.zeroPadValue(normalizeAddress(addr), 32)
}

export async function resolveIpfsUrl(uri: string): Promise<string> {
  const raw = String(uri || '').trim()
  if (!raw) return ''
  if (raw.startsWith('ipfs://')) {
    return `https://ipfs.io/ipfs/${raw.slice('ipfs://'.length)}`
  }
  return raw
}
