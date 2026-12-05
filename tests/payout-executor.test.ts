import { describe, expect, it } from 'vitest'
import { normalizePayoutMode, parseMultisigSigners } from '../src/lib/payout/executor'

describe('payout executor helpers', () => {
  it('normalizes payout mode to eoa or multisig', () => {
    expect(normalizePayoutMode(undefined)).toBe('eoa')
    expect(normalizePayoutMode('EOA')).toBe('eoa')
    expect(normalizePayoutMode('multisig')).toBe('multisig')
    expect(normalizePayoutMode('MULTISIG')).toBe('multisig')
    expect(normalizePayoutMode('safe')).toBe('eoa')
  })

  it('parses multisig signer JSON or returns empty', () => {
    expect(parseMultisigSigners('["TAaa"," TBbb "]')).toEqual(['TAaa', 'TBbb'])
    expect(parseMultisigSigners(['T1', '', 'T2'])).toEqual(['T1', 'T2'])
    expect(parseMultisigSigners('not-json')).toEqual([])
    expect(parseMultisigSigners(null)).toEqual([])
  })
})
