import { describe, expect, it } from 'vitest'
import {
  SanitizeAmountInput,
  parseNumericInput,
  parseNumericInputOr,
  toNumericInputValue,
} from '../src/utils/number'

describe('SanitizeAmountInput', () => {
  it('allows empty and intermediate decimals', () => {
    expect(SanitizeAmountInput('')).toBe('')
    expect(SanitizeAmountInput('12.')).toBe('12.')
    expect(SanitizeAmountInput('0.')).toBe('0.')
    expect(SanitizeAmountInput('.5')).toBe('0.5')
    expect(SanitizeAmountInput('12.3456', 2)).toBe('12.34')
  })

  it('strips junk and extra dots', () => {
    expect(SanitizeAmountInput('12a.3b4')).toBe('12.34')
    expect(SanitizeAmountInput('1.2.3')).toBe('1.23')
  })

  it('supports integer mode', () => {
    expect(SanitizeAmountInput('12.5', 0)).toBe('125')
    expect(SanitizeAmountInput('', 0)).toBe('')
    expect(SanitizeAmountInput('0', 0)).toBe('0')
  })
})

describe('parseNumericInput', () => {
  it('parses or returns null', () => {
    expect(parseNumericInput('')).toBeNull()
    expect(parseNumericInput('.')).toBeNull()
    expect(parseNumericInput('12.')).toBe(12)
    expect(parseNumericInput('0.5')).toBe(0.5)
    expect(parseNumericInputOr('', 7)).toBe(7)
  })

  it('round-trips toNumericInputValue', () => {
    expect(toNumericInputValue(0)).toBe('0')
    expect(toNumericInputValue(null)).toBe('')
    expect(toNumericInputValue(12.5)).toBe('12.5')
  })
})
