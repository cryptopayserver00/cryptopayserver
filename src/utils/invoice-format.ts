import { COINS } from '@/packages/constants/blockchain'
import { WEB3 } from '@/packages/web3'
import { RoundToTokenDecimals } from '@/utils/number'
import { FindTokenByChainIdsAndSymbol } from '@/utils/web3'
import Big from 'big.js'

/** Resolve on-chain decimals for an invoice crypto on a given chain/network. */
export function resolveInvoiceTokenDecimals(
  crypto: string,
  chainId: number,
  network: number
): number {
  try {
    const token = FindTokenByChainIdsAndSymbol(
      WEB3.getChainIds(network === 1, chainId),
      crypto as COINS
    )
    if (token && Number.isFinite(Number(token.decimals)) && Number(token.decimals) >= 0) {
      return Number(token.decimals)
    }
  } catch {
    // fall through
  }
  return 8
}

/**
 * Payable / settled crypto amount at on-chain precision.
 * Trims only trailing zeros after the token decimal place (keeps exact units).
 */
export function formatInvoiceCryptoAmount(
  amount: string | number | null | undefined,
  decimals: number
): string | null {
  if (amount == null || amount === '') return null
  try {
    const fixed = RoundToTokenDecimals(amount, decimals, 'halfUp')
    // Trim trailing zeros but keep at least one fractional digit if original had a fraction.
    return fixed.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '') || '0'
  } catch {
    return null
  }
}

/** Normalize chain/db timestamps (sec or ms, number or numeric string) to locale string. */
export function formatBlockchainTime(
  ts: string | number | bigint | null | undefined
): string {
  if (ts == null || ts === '') return '-'
  let n = typeof ts === 'bigint' ? Number(ts) : Number(ts)
  if (!Number.isFinite(n) || n <= 0) return '-'
  // Heuristic: < 1e12 → seconds
  if (n < 1e12) n *= 1000
  const d = new Date(n)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleString()
}

/** Normalize Prisma BigInt / string / number timestamps to ms number for JSON clients. */
export function normalizeTimestampMs(
  ts: string | number | bigint | null | undefined
): number | null {
  if (ts == null || ts === '') return null
  let n = typeof ts === 'bigint' ? Number(ts) : Number(ts)
  if (!Number.isFinite(n) || n <= 0) return null
  if (n < 1e12) n *= 1000
  return Math.trunc(n)
}

/** Fiat amount for invoice tables (2 dp for standard currencies). */
export function formatInvoiceFiatAmount(
  amount: string | number | null | undefined,
  maxDecimals = 2
): string {
  try {
    if (amount == null || amount === '') return '0'
    return new Big(String(amount)).round(maxDecimals, Big.roundHalfUp).toFixed(maxDecimals)
  } catch {
    return '0'
  }
}
