export const WALLET_ITEM_TYPE = {
  TOKENS: 'Tokens',
  TRANSACTIONS: 'Transactions',
  NFTS: 'NFTs',
  DEFI: 'DeFi',
  SPENDINGCAPS: 'Spending Caps',
} as const

/** Tabs that already have live data on /wallets/assets. */
export const WALLET_ITEM_LIVE = [
  WALLET_ITEM_TYPE.TOKENS,
  WALLET_ITEM_TYPE.TRANSACTIONS,
  WALLET_ITEM_TYPE.NFTS,
  WALLET_ITEM_TYPE.DEFI,
  WALLET_ITEM_TYPE.SPENDINGCAPS,
] as const
