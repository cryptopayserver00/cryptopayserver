import { describe, expect, it } from 'vitest'
import {
  isFullEscrowRefund,
  remainingEscrowCryptoAmount,
} from '../src/lib/escrow/remaining'
import { computeEscrowSplit } from '../src/lib/escrow/split'

describe('remainingEscrowCryptoAmount', () => {
  it('returns full amount when nothing refunded', () => {
    expect(remainingEscrowCryptoAmount('100', 0, 6)).toBe('100.000000')
  })

  it('subtracts partial refunds', () => {
    expect(remainingEscrowCryptoAmount('100', '20', 6)).toBe('80.000000')
  })

  it('floors at zero', () => {
    expect(remainingEscrowCryptoAmount('10', '12', 6)).toBe('0.000000')
    expect(isFullEscrowRefund('10', '12', 6)).toBe(true)
  })
})

describe('release split after partial refund', () => {
  it('applies 20/80 to remaining 80', () => {
    const remaining = remainingEscrowCryptoAmount('100', '20', 6)
    const split = computeEscrowSplit(remaining, 2000, 6)
    expect(Number(split.platformCryptoAmount)).toBe(16)
    expect(Number(split.beneficiaryCryptoAmount)).toBe(64)
  })
})
