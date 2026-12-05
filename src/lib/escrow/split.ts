import Big from 'big.js'
import { RoundToTokenDecimals } from '@/utils/number'

export type EscrowSplit = {
  platformFeeBps: number
  platformCryptoAmount: string
  beneficiaryCryptoAmount: string
}

/** Split crypto amount by platform fee bps. Platform gets floor-ish via half-up on platform share; beneficiary gets the remainder. */
export function computeEscrowSplit(
  cryptoAmount: string | number,
  platformFeeBps: number,
  decimals: number
): EscrowSplit {
  const bps = Math.max(0, Math.min(10000, Math.trunc(Number(platformFeeBps) || 0)))
  const total = new Big(String(cryptoAmount))
  if (total.lte(0)) {
    return {
      platformFeeBps: bps,
      platformCryptoAmount: RoundToTokenDecimals(0, decimals, 'halfUp'),
      beneficiaryCryptoAmount: RoundToTokenDecimals(0, decimals, 'halfUp'),
    }
  }

  const platform = total.times(bps).div(10000)
  const platformRounded = RoundToTokenDecimals(platform.toString(), decimals, 'halfUp')
  const beneficiary = total.minus(platformRounded)
  const beneficiaryRounded = RoundToTokenDecimals(
    beneficiary.lt(0) ? '0' : beneficiary.toString(),
    decimals,
    'halfUp'
  )

  return {
    platformFeeBps: bps,
    platformCryptoAmount: platformRounded,
    beneficiaryCryptoAmount: beneficiaryRounded,
  }
}
