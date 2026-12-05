import { describe, expect, it } from 'vitest'
import { computeEscrowSplit } from '@/lib/escrow/split'

describe('computeEscrowSplit', () => {
  it('splits 20/80 on USDT 6 decimals', () => {
    const split = computeEscrowSplit('100', 2000, 6)
    expect(split.platformFeeBps).toBe(2000)
    expect(Number(split.platformCryptoAmount)).toBe(20)
    expect(Number(split.beneficiaryCryptoAmount)).toBe(80)
  })

  it('clamps bps and keeps remainder on beneficiary', () => {
    const split = computeEscrowSplit('10.123456', 2500, 6)
    expect(split.platformFeeBps).toBe(2500)
    expect(Number(split.platformCryptoAmount) + Number(split.beneficiaryCryptoAmount)).toBeCloseTo(
      10.123456,
      5
    )
  })
})
