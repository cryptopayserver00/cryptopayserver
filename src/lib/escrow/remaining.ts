import Big from 'big.js'
import { RoundToTokenDecimals } from '@/utils/number'

/** Crypto still available for release or further refund while held. */
export function remainingEscrowCryptoAmount(
  cryptoAmount: string | number | null | undefined,
  refundedCryptoAmount: string | number | null | undefined,
  decimals: number
): string {
  const total = new Big(String(cryptoAmount ?? 0))
  const refunded = new Big(String(refundedCryptoAmount ?? 0))
  const remaining = total.minus(refunded)
  if (remaining.lte(0)) {
    return RoundToTokenDecimals(0, decimals, 'halfUp')
  }
  return RoundToTokenDecimals(remaining.toString(), decimals, 'halfUp')
}

export function isFullEscrowRefund(
  cryptoAmount: string | number | null | undefined,
  refundedAfter: string | number | null | undefined,
  decimals: number
): boolean {
  const remaining = remainingEscrowCryptoAmount(cryptoAmount, refundedAfter, decimals)
  return new Big(remaining).lte(0)
}
