import { describe, expect, it } from 'vitest'
import {
  assertBeneficiaryAllowed,
  isAddressAllowlisted,
  normalizeAllowlistAddress,
  parseBeneficiaryAllowlist,
} from '../src/lib/escrow/allowlist'

describe('beneficiary allowlist', () => {
  it('parses JSON and comma-ready arrays', () => {
    expect(parseBeneficiaryAllowlist('["TAaa"," TBbb "]')).toEqual(['TAaa', 'TBbb'])
    expect(parseBeneficiaryAllowlist(['T1', '', 'T2'])).toEqual(['T1', 'T2'])
    expect(parseBeneficiaryAllowlist('nope')).toEqual([])
  })

  it('matches Tron Base58 exactly and EVM case-insensitively', () => {
    expect(normalizeAllowlistAddress('0xAbCdEf00112233445566778899aabbccddeeff00')).toBe(
      '0xabcdef00112233445566778899aabbccddeeff00'
    )
    expect(isAddressAllowlisted('TExactCase', ['TExactCase', 'TOther'])).toBe(true)
    expect(isAddressAllowlisted('texactcase', ['TExactCase'])).toBe(false)
  })

  it('enforces allowlist only when required', () => {
    expect(
      assertBeneficiaryAllowed({
        beneficiaryAddress: 'TSchool',
        requireAllowlist: false,
        allowlist: [],
      }).ok
    ).toBe(true)

    expect(
      assertBeneficiaryAllowed({
        beneficiaryAddress: 'TSchool',
        requireAllowlist: true,
        allowlist: ['TOther'],
      }).ok
    ).toBe(false)

    expect(
      assertBeneficiaryAllowed({
        beneficiaryAddress: 'TSchool',
        requireAllowlist: true,
        allowlist: ['TSchool'],
      }).ok
    ).toBe(true)
  })
})
