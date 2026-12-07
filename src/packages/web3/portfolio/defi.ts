import { Contract, ethers } from 'ethers'
import { CHAINIDS } from '@/packages/constants/blockchain'
import { ERC20Abi } from '../abi/erc20'
import { getEvmProvider, isEvmChainIds, normalizeAddress } from './evm'
import { DEFI_TOKENS_BY_CHAIN, type DefiPositionToken } from './registries'

export type DefiPosition = {
  protocol: string
  category: DefiPositionToken['category']
  symbol: string
  name: string
  tokenAddress: string
  balance: string
  balanceRaw: string
  decimals: number
}

export async function findDefiPositions(
  chainIds: CHAINIDS,
  owner: string
): Promise<{
  supported: boolean
  items: DefiPosition[]
  note?: string
}> {
  if (!isEvmChainIds(chainIds)) {
    return {
      supported: false,
      items: [],
      note: 'DeFi position scanning currently supports EVM networks only.',
    }
  }

  const registry = DEFI_TOKENS_BY_CHAIN[chainIds] || []
  if (registry.length === 0) {
    return {
      supported: true,
      items: [],
      note: 'No DeFi position tokens are registered for this network yet.',
    }
  }

  const provider = await getEvmProvider(chainIds)
  const ownerAddr = normalizeAddress(owner)
  const items: DefiPosition[] = []

  await Promise.all(
    registry.map(async (token) => {
      try {
        const tokenAddress = normalizeAddress(token.address)
        const contract = new Contract(tokenAddress, ERC20Abi, provider)
        const raw: bigint = await contract.balanceOf(ownerAddr)
        if (raw <= BigInt(0)) return
        items.push({
          protocol: token.protocol,
          category: token.category,
          symbol: token.symbol,
          name: token.name,
          tokenAddress,
          balance: ethers.formatUnits(raw, token.decimals),
          balanceRaw: raw.toString(),
          decimals: token.decimals,
        })
      } catch {
        /* ignore non-standard tokens */
      }
    })
  )

  items.sort((a, b) => a.protocol.localeCompare(b.protocol) || a.symbol.localeCompare(b.symbol))

  return {
    supported: true,
    items,
    note:
      items.length === 0
        ? 'No registered DeFi receipt-token balances found for this address.'
        : undefined,
  }
}
