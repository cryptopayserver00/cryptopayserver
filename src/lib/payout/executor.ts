export type PayoutExecRequest = {
  payoutDbId: number
  payoutId: bigint | number
  storeId: number
  userId: number
  chainId: number
  network: number
  fromAddress: string
  toAddress: string
  crypto: string
  cryptoAmount: string
  contractAddress?: string
}

export type PayoutExecResult =
  | { kind: 'broadcast'; txHash: string; mode: string }
  | { kind: 'proposal'; proposalId: number; mode: string; status: string }

export interface PayoutExecutor {
  mode: string
  execute(req: PayoutExecRequest): Promise<PayoutExecResult>
}

/** Keep string literals here so unit tests avoid SVG-heavy constants barrels. */
export function normalizePayoutMode(raw: unknown): string {
  const mode = String(raw || 'eoa').toLowerCase()
  if (mode === 'multisig') return 'multisig'
  return 'eoa'
}

export function parseMultisigSigners(raw: unknown): string[] {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw
    if (!Array.isArray(parsed)) return []
    return parsed.map((x) => String(x || '').trim()).filter(Boolean)
  } catch {
    return []
  }
}
