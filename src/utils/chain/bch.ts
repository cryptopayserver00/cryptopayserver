export function GetBlockchainTxUrl(isMainnet: boolean, hash: string): string {
  return isMainnet
    ? `https://bchexplorer.cash/tx/${hash}`
    : // Product BCH testnet is chipnet. imaginary.cash explorer often 500s (node RPC down).
      `https://blockexplorer.cash/chipnet/tx/${hash}`
}

export function GetBlockchainAddressUrl(isMainnet: boolean, address: string): string {
  return isMainnet
    ? `https://bchexplorer.cash/address/${address}`
    : `https://blockexplorer.cash/chipnet/address/${address}`
}

/** Esplora-compatible API base. Mainnet uses bchexplorer; testnet falls back to node/BLOCKSCAN. */
export function GetNodeApi(isMainnet: boolean): string {
  return isMainnet ? 'https://bchexplorer.cash/api' : ''
}
