import { completeChat, type ChatMessage } from './client'
import type { ResolvedAiCredentials } from './settings'
import { recordAiUsage } from './usage'

export async function runAiCompletion(params: {
  credentials: ResolvedAiCredentials
  storeId: number
  actorUserId?: number | null
  requestKind: string
  resourceType?: string | null
  resourceId?: string | null
  messages: ChatMessage[]
  maxTokens?: number
}): Promise<{
  answer: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
}> {
  try {
    const completion = await completeChat({
      baseUrl: params.credentials.baseUrl,
      apiKey: params.credentials.apiKey,
      model: params.credentials.model,
      messages: params.messages,
      maxTokens: params.maxTokens,
    })
    await recordAiUsage({
      storeId: params.storeId,
      actorUserId: params.actorUserId,
      source: params.credentials.source,
      planCode: params.credentials.planCode,
      provider: params.credentials.provider,
      model: params.credentials.model,
      requestKind: params.requestKind,
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      promptTokens: completion.promptTokens,
      completionTokens: completion.completionTokens,
      totalTokens: completion.totalTokens,
      outcome: 'success',
    })
    return {
      answer: completion.content,
      promptTokens: completion.promptTokens,
      completionTokens: completion.completionTokens,
      totalTokens: completion.totalTokens,
    }
  } catch (e) {
    await recordAiUsage({
      storeId: params.storeId,
      actorUserId: params.actorUserId,
      source: params.credentials.source,
      planCode: params.credentials.planCode,
      provider: params.credentials.provider,
      model: params.credentials.model,
      requestKind: params.requestKind,
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      outcome: 'failure',
      errorCode: 'provider',
    })
    throw e
  }
}
