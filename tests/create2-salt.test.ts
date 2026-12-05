import { describe, expect, it } from 'vitest'
import { buildDepositSalt } from '../src/lib/create2/address'

describe('buildDepositSalt', () => {
  it('is stable for the same store and order', () => {
    expect(buildDepositSalt(1, 42)).toBe(buildDepositSalt(1, 42))
  })

  it('differs across store or order to avoid collisions', () => {
    const a = buildDepositSalt(1, 100)
    const b = buildDepositSalt(1, 101)
    const c = buildDepositSalt(2, 100)
    expect(a).not.toBe(b)
    expect(a).not.toBe(c)
    expect(a.startsWith('0x')).toBe(true)
    expect(a.length).toBe(66)
  })
})
