import { describe, expect, it } from 'vitest'
import { LNDHUB } from '@/packages/lightning/core/lndhub'
import { lightningProbeUrl } from '@/packages/lightning'
import { LIGHTNINGNAME } from '@/packages/constants/blockchain/lightning'
import { BtcToMsatoshis } from '@/utils/number'

describe('LNDHUB connection parsing', () => {
  it('parses https://login:password@host', () => {
    expect(LNDHUB.parseServer('https://alice:secret@lndhub.io')).toEqual({
      baseUrl: 'https://lndhub.io',
      login: 'alice',
      password: 'secret',
    })
  })

  it('parses lndhub://login:password@https://host', () => {
    expect(LNDHUB.parseServer('lndhub://alice:secret@https://lndhub.io/')).toEqual({
      baseUrl: 'https://lndhub.io',
      login: 'alice',
      password: 'secret',
    })
  })

  it('normalizes raw BlueWallet URLs into type= connection strings', () => {
    expect(LNDHUB.normalizeConnectionText('lndhub://alice:secret@https://lndhub.io')).toBe(
      'type=lndhub;server=lndhub://alice:secret@https://lndhub.io'
    )
  })
})

describe('lightningProbeUrl', () => {
  it('strips LNDhub credentials for SSRF checks', () => {
    expect(lightningProbeUrl(LIGHTNINGNAME.LNDHUB, 'https://alice:secret@lndhub.io')).toBe(
      'https://lndhub.io'
    )
    expect(
      lightningProbeUrl(LIGHTNINGNAME.LNDHUB, 'lndhub://alice:secret@https://lndhub.io')
    ).toBe('https://lndhub.io')
  })

  it('keeps plain LND / Blink / OpenNode HTTPS servers', () => {
    expect(lightningProbeUrl(LIGHTNINGNAME.LND, 'https://mylnd:8080')).toBe('https://mylnd:8080')
    expect(lightningProbeUrl(LIGHTNINGNAME.BLINK, 'https://api.blink.sv/graphql')).toBe(
      'https://api.blink.sv/graphql'
    )
    expect(lightningProbeUrl(LIGHTNINGNAME.OPENNODE, 'https://dev-api.opennode.com')).toBe(
      'https://dev-api.opennode.com'
    )
  })
})

describe('invoice amount units', () => {
  it('uses millisatoshis as the shared invoice unit', () => {
    expect(BtcToMsatoshis('0.00010000')).toBe(10_000_000)
    // LNDHUB / LNBits / OpenNode / Blink convert msat -> sat internally
    expect(Math.floor(BtcToMsatoshis('0.00010000') / 1000)).toBe(10_000)
  })
})
