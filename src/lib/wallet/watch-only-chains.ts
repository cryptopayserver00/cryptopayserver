import { CHAINS } from '@/packages/constants/blockchain/chain'

export const WATCH_ONLY_MODE = {
  Address: 'address',
  Xpub: 'xpub',
} as const

export type WatchOnlyMode = (typeof WATCH_ONLY_MODE)[keyof typeof WATCH_ONLY_MODE]

export type WatchOnlyChainKey =
  | 'bitcoin'
  | 'litecoin'
  | 'xrp'
  | 'bitcoincash'
  | 'ethereum'
  | 'tron'
  | 'solana'
  | 'ton'

export type WatchOnlyChainSpec = {
  key: WatchOnlyChainKey
  chainId: number
  label: string
  note: string
  networkAgnostic: boolean
}

export const WATCH_ONLY_CHAINS: WatchOnlyChainSpec[] = [
  { key: 'bitcoin', chainId: CHAINS.BITCOIN, label: 'Bitcoin', note: 'NATIVESEGWIT', networkAgnostic: false },
  { key: 'litecoin', chainId: CHAINS.LITECOIN, label: 'Litecoin', note: 'LITECOIN', networkAgnostic: false },
  { key: 'xrp', chainId: CHAINS.XRP, label: 'XRP', note: 'XRP', networkAgnostic: true },
  { key: 'bitcoincash', chainId: CHAINS.BITCOINCASH, label: 'Bitcoin Cash', note: 'BITCOINCASH', networkAgnostic: false },
  { key: 'ethereum', chainId: CHAINS.ETHEREUM, label: 'Ethereum', note: 'ETHEREUM', networkAgnostic: true },
  { key: 'tron', chainId: CHAINS.TRON, label: 'Tron', note: 'TRON', networkAgnostic: true },
  { key: 'solana', chainId: CHAINS.SOLANA, label: 'Solana', note: 'SOLANA', networkAgnostic: true },
  { key: 'ton', chainId: CHAINS.TON, label: 'TON', note: 'TON', networkAgnostic: false },
]
