import { describe, expect, it } from 'vitest'
import { outboundBlockMessage, payoutScreeningGate } from '@/lib/risk/address-screen-policy'

describe('address screening policy', () => {
  it('allows clean and skipped screens', () => {
    expect(payoutScreeningGate({ action: 'allow', reason: '' })).toEqual({ forceApproval: false })
    expect(payoutScreeningGate({ action: 'skipped', reason: '' })).toEqual({ forceApproval: false })
    expect(outboundBlockMessage({ action: 'allow', reason: '' })).toBeNull()
  })

  it('forces approval for review hits', () => {
    expect(payoutScreeningGate({ action: 'review', reason: 'manual review list' })).toEqual({
      forceApproval: true,
    })
  })

  it('rejects block and unavailable outbound screens', () => {
    expect(payoutScreeningGate({ action: 'block', reason: 'OFAC' }).reject).toMatch(/blocked/)
    expect(payoutScreeningGate({ action: 'unavailable', reason: 'timeout' }).reject).toMatch(
      /unavailable/
    )
    expect(outboundBlockMessage({ action: 'review', reason: 'watch' })).toMatch(/review/)
  })
})
