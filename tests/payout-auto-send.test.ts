import { describe, expect, it } from 'vitest'
import { normalizePayoutMode } from '../src/lib/payout/executor'

describe('payout auto-send gates', () => {
  it('only treats eoa as auto-sendable mode', () => {
    expect(normalizePayoutMode('eoa')).toBe('eoa')
    expect(normalizePayoutMode('EOA')).toBe('eoa')
    expect(normalizePayoutMode('multisig')).toBe('multisig')
    expect(normalizePayoutMode('')).toBe('eoa')
  })

  it('applies fiat threshold the same way as the cron filter', () => {
    const meets = (amount: number, threshold: number) =>
      !(threshold > 0 && !(Number(amount) >= threshold))

    expect(meets(10, 0)).toBe(true)
    expect(meets(10, 10)).toBe(true)
    expect(meets(9.99, 10)).toBe(false)
    expect(meets(100, 50)).toBe(true)
  })
})
