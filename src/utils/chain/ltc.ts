export function GetBlockchainTxUrl(isMainnet: boolean, hash: string): string {
  return isMainnet
    ? `https://litecoinspace.org/tx/${hash}`
    : `https://litecoinspace.org/testnet/tx/${hash}`
}

export function GetBlockchainAddressUrl(isMainnet: boolean, address: string): string {
  return isMainnet
    ? `https://litecoinspace.org/address/${address}`
    : `https://litecoinspace.org/testnet/address/${address}`
}

/** Primary Esplora indexer (litecoinspace). */
export function GetNodeApi(isMainnet: boolean): string {
  return isMainnet
    ? 'https://litecoinspace.org/api'
    : 'https://litecoinspace.org/testnet/api'
}

/**
 * BlockCypher fallback for LTC mainnet only (no public LTC testnet).
 * Optional token: BLOCKCYPHER_TOKEN / NEXT_PUBLIC_BLOCKCYPHER_TOKEN.
 */
export function GetBlockCypherApi(isMainnet: boolean): string | null {
  if (!isMainnet) return null
  return 'https://api.blockcypher.com/v1/ltc/main'
}

export function GetBlockCypherToken(): string | undefined {
  return (
    process.env.BLOCKCYPHER_TOKEN ||
    process.env.NEXT_PUBLIC_BLOCKCYPHER_TOKEN ||
    undefined
  )
}
