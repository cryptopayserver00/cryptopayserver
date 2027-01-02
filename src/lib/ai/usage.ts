import { prisma } from '@/lib/prisma'
import { currentUsagePeriod } from './constants'

export async function recordAiUsage(input: {
  storeId: number
  actorUserId?: number | null
  source: string
  planCode: string
  provider: string
  model: string
  requestKind: string
  resourceType?: string | null
  resourceId?: string | null
  promptTokens?: number
  completionTokens?: number
  totalTokens?: number
  outcome: 'success' | 'failure' | 'denied'
  errorCode?: string | null
}): Promise<void> {
  try {
    await prisma.ai_usage_events.create({
      data: {
        store_id: input.storeId,
        actor_user_id: input.actorUserId ?? null,
        source: input.source.slice(0, 16),
        period_key: currentUsagePeriod(),
        plan_code: (input.planCode || 'none').slice(0, 32),
        provider: input.provider.slice(0, 32),
        model: input.model.slice(0, 128),
        request_kind: input.requestKind.slice(0, 32),
        resource_type: input.resourceType ? String(input.resourceType).slice(0, 32) : null,
        resource_id: input.resourceId ? String(input.resourceId).slice(0, 64) : null,
        prompt_tokens: input.promptTokens || 0,
        completion_tokens: input.completionTokens || 0,
        total_tokens: input.totalTokens || 0,
        outcome: input.outcome,
        error_code: input.errorCode ? String(input.errorCode).slice(0, 64) : null,
      },
    })
  } catch (e) {
    console.error('[ai] recordAiUsage failed', e)
  }
}
