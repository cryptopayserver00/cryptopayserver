/** CPS store UI / DB network flag: 1 = mainnet, 2 = testnet (e.g. Tron Nile). */
export type CpsNetworkId = 1 | 2

export function parseCpsNetworkId(raw: unknown): CpsNetworkId | null {
  const n = Number(raw)
  if (n === 1 || n === 2) return n
  return null
}

export function requireCpsNetworkId(raw: unknown): CpsNetworkId {
  const n = parseCpsNetworkId(raw)
  if (!n) throw new Error('Invalid network (want 1=mainnet or 2=testnet)')
  return n
}

export function networkLabel(network: CpsNetworkId): string {
  return network === 1 ? 'mainnet' : 'testnet'
}
