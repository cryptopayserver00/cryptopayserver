import { describe, expect, it } from 'vitest'
import {
  formatTronSweepError,
  isRetryableTronSweepError,
  sameTronAddress,
} from '../src/lib/create2/sweep-tron-helpers'

describe('create2 sweep tron helpers', () => {
  it('sameTronAddress matches eth-form addresses', () => {
    expect(sameTronAddress('', '')).toBe(false)
    expect(
      sameTronAddress(
        '0x1111111111111111111111111111111111111111',
        '0x1111111111111111111111111111111111111111'
      )
    ).toBe(true)
    expect(
      sameTronAddress(
        '0x1111111111111111111111111111111111111111',
        '0x2222222222222222222222222222222222222222'
      )
    ).toBe(false)
  })

  it('classifies energy/bandwidth errors as retryable', () => {
    expect(isRetryableTronSweepError('Insufficient TRX / energy / bandwidth (ENERGY)')).toBe(true)
    expect(isRetryableTronSweepError('bad amount')).toBe(false)
    expect(isRetryableTronSweepError('not treasury')).toBe(false)
  })

  it('decodes hex tron broadcast messages when possible', () => {
    const hex = Buffer.from('BANDWIDTH_ERROR', 'utf8').toString('hex')
    const msg = formatTronSweepError({ message: hex })
    expect(msg.toUpperCase()).toContain('BANDWIDTH')
    expect(msg.toUpperCase()).toContain('INSUFFICIENT')
  })
})
