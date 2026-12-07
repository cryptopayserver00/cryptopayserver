import axios from 'axios'
import { Contract, ethers } from 'ethers'
import { CHAINIDS } from '@/packages/constants/blockchain'
import { ERC721Abi } from '../abi/erc721'
import {
  getEvmProvider,
  isEvmChainIds,
  normalizeAddress,
  resolveIpfsUrl,
  topicAddress,
} from './evm'
import { alchemyNftNetwork, NFT_COLLECTIONS_BY_CHAIN } from './registries'

export type NftItem = {
  contractAddress: string
  tokenId: string
  name: string
  collectionName: string
  description?: string
  imageUrl?: string
  tokenUri?: string
  standard: 'ERC721' | 'ERC1155' | 'unknown'
  source: 'alchemy' | 'onchain'
}

const TRANSFER_TOPIC = ethers.id('Transfer(address,address,uint256)')
const ZERO = ethers.ZeroAddress
const LOG_WINDOW = BigInt(80000)

function alchemyApiKey(): string {
  return String(process.env.ALCHEMY_API_KEY || process.env.ALCHEMY_NFT_API_KEY || '').trim()
}

async function fetchMetadata(tokenUri: string): Promise<{
  name?: string
  description?: string
  image?: string
}> {
  try {
    const url = await resolveIpfsUrl(tokenUri)
    if (!url) return {}
    if (url.startsWith('data:application/json')) {
      const b64 = url.split(',')[1] || ''
      const json = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'))
      return {
        name: json.name,
        description: json.description,
        image: json.image ? await resolveIpfsUrl(String(json.image)) : undefined,
      }
    }
    const res = await axios.get(url, { timeout: 12_000, proxy: false })
    const data = res.data || {}
    return {
      name: data.name,
      description: data.description,
      image: data.image ? await resolveIpfsUrl(String(data.image)) : undefined,
    }
  } catch {
    return {}
  }
}

async function fetchViaAlchemy(
  chainIds: CHAINIDS,
  owner: string
): Promise<NftItem[] | null> {
  const key = alchemyApiKey()
  const network = alchemyNftNetwork(chainIds)
  if (!key || !network) return null

  const url = `https://${network}.g.alchemy.com/nft/v3/${key}/getNFTsForOwner`
  try {
    const res = await axios.get(url, {
      params: {
        owner,
        withMetadata: true,
        pageSize: 100,
      },
      timeout: 20_000,
      proxy: false,
    })
    const owned = res.data?.ownedNfts || []
    return owned.map((nft: any) => {
      const contract = String(nft.contract?.address || '')
      const tokenId = String(nft.tokenId ?? nft.id?.tokenId ?? '')
      const image =
        nft.image?.cachedUrl ||
        nft.image?.originalUrl ||
        nft.media?.[0]?.gateway ||
        nft.raw?.metadata?.image ||
        ''
      return {
        contractAddress: contract ? normalizeAddress(contract) : contract,
        tokenId,
        name: String(nft.name || nft.raw?.metadata?.name || `#${tokenId}`),
        collectionName: String(nft.contract?.name || nft.collection?.name || 'Collection'),
        description: nft.description || nft.raw?.metadata?.description,
        imageUrl: image ? String(image) : undefined,
        tokenUri: nft.tokenUri || undefined,
        standard: String(nft.tokenType || '').toUpperCase().includes('1155')
          ? 'ERC1155'
          : 'ERC721',
        source: 'alchemy' as const,
      }
    })
  } catch (e) {
    console.warn('[nfts] Alchemy fetch failed', e)
    return null
  }
}

async function tokenIdsViaEnumerable(
  contract: Contract,
  owner: string
): Promise<bigint[]> {
  try {
    const balance: bigint = await contract.balanceOf(owner)
    if (balance <= BigInt(0)) return []
    const limit = balance > BigInt(50) ? BigInt(50) : balance
    const ids: bigint[] = []
    for (let i = BigInt(0); i < limit; i += BigInt(1)) {
      ids.push(await contract.tokenOfOwnerByIndex(owner, i))
    }
    return ids
  } catch {
    return []
  }
}

async function tokenIdsViaLogs(
  provider: ethers.JsonRpcProvider,
  collection: string,
  owner: string
): Promise<bigint[]> {
  try {
    const latest = BigInt(await provider.getBlockNumber())
    const fromBlock = latest > LOG_WINDOW ? latest - LOG_WINDOW : BigInt(0)
    const ownerTopic = topicAddress(owner)
    const [incoming, outgoing] = await Promise.all([
      provider.getLogs({
        address: collection,
        fromBlock,
        toBlock: latest,
        topics: [TRANSFER_TOPIC, null, ownerTopic],
      }),
      provider.getLogs({
        address: collection,
        fromBlock,
        toBlock: latest,
        topics: [TRANSFER_TOPIC, ownerTopic],
      }),
    ])

    const held = new Set<string>()
    for (const log of incoming) {
      const tokenId = BigInt(log.topics[3] || '0x0').toString()
      held.add(tokenId)
    }
    for (const log of outgoing) {
      const to = log.topics[2] ? normalizeAddress(ethers.dataSlice(log.topics[2], 12)) : ZERO
      const tokenId = BigInt(log.topics[3] || '0x0').toString()
      if (to.toLowerCase() !== owner.toLowerCase()) {
        held.delete(tokenId)
      }
    }
    return [...held].map((id) => BigInt(id)).slice(0, 50)
  } catch (e) {
    console.warn('[nfts] log scan failed', collection, e)
    return []
  }
}

async function fetchViaOnchain(
  chainIds: CHAINIDS,
  owner: string
): Promise<NftItem[]> {
  const collections = NFT_COLLECTIONS_BY_CHAIN[chainIds] || []
  if (collections.length === 0) return []

  const provider = await getEvmProvider(chainIds)
  const ownerAddr = normalizeAddress(owner)
  const items: NftItem[] = []

  for (const col of collections) {
    let address: string
    try {
      address = normalizeAddress(col.address)
    } catch {
      continue
    }
    const contract = new Contract(address, ERC721Abi, provider)
    let balance = BigInt(0)
    try {
      balance = await contract.balanceOf(ownerAddr)
    } catch {
      continue
    }
    if (balance <= BigInt(0)) continue

    let ids: bigint[] = []
    if (col.enumerable !== false) {
      ids = await tokenIdsViaEnumerable(contract, ownerAddr)
    }
    if (ids.length === 0) {
      ids = await tokenIdsViaLogs(provider, address, ownerAddr)
    }

    // Fallback: if balance > 0 but we couldn't enumerate, still show a placeholder card.
    if (ids.length === 0 && balance > BigInt(0)) {
      items.push({
        contractAddress: address,
        tokenId: '?',
        name: `${col.name} × ${balance.toString()}`,
        collectionName: col.name,
        standard: 'ERC721',
        source: 'onchain',
      })
      continue
    }

    for (const tokenId of ids) {
      let tokenUri = ''
      try {
        tokenUri = String(await contract.tokenURI(tokenId))
      } catch {
        /* CryptoPunks-style contracts may lack tokenURI */
      }
      const meta = tokenUri ? await fetchMetadata(tokenUri) : {}
      items.push({
        contractAddress: address,
        tokenId: tokenId.toString(),
        name: meta.name || `${col.name} #${tokenId.toString()}`,
        collectionName: col.name,
        description: meta.description,
        imageUrl: meta.image,
        tokenUri: tokenUri || undefined,
        standard: 'ERC721',
        source: 'onchain',
      })
    }
  }

  return items
}

export async function findWalletNfts(
  chainIds: CHAINIDS,
  owner: string
): Promise<{
  supported: boolean
  items: NftItem[]
  indexer: 'alchemy' | 'onchain' | 'none'
  note?: string
}> {
  if (!isEvmChainIds(chainIds)) {
    return {
      supported: false,
      items: [],
      indexer: 'none',
      note: 'NFT indexing currently supports EVM networks only.',
    }
  }

  const alchemy = await fetchViaAlchemy(chainIds, owner)
  if (alchemy) {
    return {
      supported: true,
      items: alchemy,
      indexer: 'alchemy',
      note:
        alchemy.length === 0
          ? 'No NFTs found for this address via Alchemy.'
          : undefined,
    }
  }

  const onchain = await fetchViaOnchain(chainIds, owner)
  const hasCollections = (NFT_COLLECTIONS_BY_CHAIN[chainIds] || []).length > 0
  return {
    supported: true,
    items: onchain,
    indexer: 'onchain',
    note: !hasCollections
      ? 'Set ALCHEMY_API_KEY for full NFT indexing, or add curated collections for this network.'
      : onchain.length === 0
        ? 'No holdings found in curated collections. Set ALCHEMY_API_KEY for broader indexing.'
        : 'Indexed from curated collections (set ALCHEMY_API_KEY for full coverage).',
  }
}
