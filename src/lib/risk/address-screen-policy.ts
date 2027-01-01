export type AmlAction = 'allow' | 'review' | 'block' | 'unavailable' | 'skipped'

export type AddressScreenDecision = {
  action: AmlAction
  reason: string
  result?: {
    available: boolean
    action: string
    reason: string
    labels: string[]
  }
}

export function outboundBlockMessage(decision: AddressScreenDecision): string | null {
  if (decision.action === 'allow' || decision.action === 'skipped') return null
  if (decision.action === 'review') {
    return `Address requires platform review: ${decision.reason}`
  }
  if (decision.action === 'unavailable') {
    return `Address screening unavailable: ${decision.reason}`
  }
  return `Address blocked by risk screening: ${decision.reason}`
}

/** Payouts can park review hits in Awaiting Approval. Immediate sends cannot. */
export function payoutScreeningGate(decision: AddressScreenDecision): {
  reject?: string
  forceApproval: boolean
} {
  if (decision.action === 'allow' || decision.action === 'skipped') {
    return { forceApproval: false }
  }
  if (decision.action === 'review') {
    return { forceApproval: true }
  }
  return {
    reject: outboundBlockMessage(decision) || 'Address blocked by risk screening',
    forceApproval: false,
  }
}
