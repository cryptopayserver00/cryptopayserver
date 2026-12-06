import { toEthFormAddress } from '@/lib/create2/address'

export function formatTronSweepError(broadcast: {
  message?: unknown
  code?: unknown
} | null): string {
  const raw = String(broadcast?.message || broadcast?.code || 'tron broadcast failed')
  let decoded = raw
  try {
    if (/^[0-9a-fA-F]+$/.test(raw) && raw.length % 2 === 0) {
      decoded = Buffer.from(raw, 'hex').toString('utf8')
    }
  } catch {
    decoded = raw
  }
  const upper = decoded.toUpperCase()
  if (
    upper.includes('BANDWITH') ||
    upper.includes('BANDWIDTH') ||
    upper.includes('ENERGY') ||
    upper.includes('BALANCE') ||
    upper.includes('FEE')
  ) {
    return `Insufficient TRX / energy / bandwidth (${decoded}). Fund the treasury and retry.`
  }
  return decoded
}

export function isRetryableTronSweepError(message: string): boolean {
  const upper = String(message || '').toUpperCase()
  return (
    upper.includes('ENERGY') ||
    upper.includes('BANDWIDTH') ||
    upper.includes('BANDWITH') ||
    upper.includes('BALANCE') ||
    upper.includes('FEE') ||
    upper.includes('INSUFFICIENT') ||
    upper.includes('TIMEOUT') ||
    upper.includes('NOT CONFIRMED')
  )
}

/** True when both addresses resolve to the same 20-byte account. */
export function sameTronAddress(a: string, b: string): boolean {
  try {
    return toEthFormAddress(a) === toEthFormAddress(b)
  } catch {
    return false
  }
}
