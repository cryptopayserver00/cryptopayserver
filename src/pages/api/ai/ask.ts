import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import {
  AI_KEY_MODE,
  AI_MAX_HISTORY_MESSAGES,
  AI_MAX_QUESTION_CHARS,
  ASSISTANT_SYSTEM_PROMPT,
  buildStoreOpsContext,
  completeChat,
  extractOrderIdFromQuestion,
  getOrCreatePlatformAiSettings,
  getOrCreateStoreAiSettings,
  looksLikeSecretPrompt,
  recordAiUsage,
  resolveAiCredentials,
} from '@/lib/ai'

type HistoryItem = { role?: string; content?: string }

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.body.store_id,
      STORE_PERMISSION.ViewStores,
      req.body.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: `ai-ask:${access.actorUserId}`,
        limit: 30,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const question = String(req.body.question || '').trim()
    if (!question) {
      return res.status(200).json({ message: 'Question is required', result: false, data: null })
    }
    if (question.length > AI_MAX_QUESTION_CHARS) {
      return res.status(200).json({ message: 'Question is too long', result: false, data: null })
    }
    if (looksLikeSecretPrompt(question)) {
      return res.status(200).json({
        message: 'Do not paste mnemonics, private keys, or wallet passwords',
        result: false,
        data: null,
      })
    }

    const [store, platform] = await Promise.all([
      getOrCreateStoreAiSettings(access.storeId, access.ownerUserId),
      getOrCreatePlatformAiSettings(),
    ])
    const resolved = await resolveAiCredentials({ store, platform })
    if (!resolved.ok) {
      await recordAiUsage({
        storeId: access.storeId,
        actorUserId: access.actorUserId,
        source: store.key_mode === AI_KEY_MODE.Byok ? 'byok' : 'platform',
        planCode: store.plan_code,
        provider: store.provider,
        model: store.model,
        requestKind: 'assistant',
        outcome: 'denied',
        errorCode: 'access',
      })
      return res.status(200).json({ message: resolved.reason, result: false, data: null })
    }

    const orderId =
      String(req.body.order_id || '').trim() || extractOrderIdFromQuestion(question)
    const context = await buildStoreOpsContext({
      storeId: access.storeId,
      orderId: orderId || undefined,
    })

    const historyRaw = Array.isArray(req.body.history) ? (req.body.history as HistoryItem[]) : []
    const history = historyRaw
      .slice(-AI_MAX_HISTORY_MESSAGES)
      .map((item) => ({
        role: item.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        content: String(item.content || '').slice(0, AI_MAX_QUESTION_CHARS),
      }))
      .filter((item) => item.content)

    try {
      const completion = await completeChat({
        baseUrl: resolved.credentials.baseUrl,
        apiKey: resolved.credentials.apiKey,
        model: resolved.credentials.model,
        messages: [
          { role: 'system', content: ASSISTANT_SYSTEM_PROMPT },
          {
            role: 'system',
            content: `Store operations context (secrets redacted):\n${context.summary}`,
          },
          ...history,
          { role: 'user', content: question },
        ],
      })

      await recordAiUsage({
        storeId: access.storeId,
        actorUserId: access.actorUserId,
        source: resolved.credentials.source,
        planCode: resolved.credentials.planCode,
        provider: resolved.credentials.provider,
        model: resolved.credentials.model,
        requestKind: 'assistant',
        resourceType: context.resourceType,
        resourceId: context.resourceId,
        promptTokens: completion.promptTokens,
        completionTokens: completion.completionTokens,
        totalTokens: completion.totalTokens,
        outcome: 'success',
      })

      return res.status(200).json({
        message: '',
        result: true,
        data: {
          answer: completion.content,
          source: resolved.credentials.source,
          model: resolved.credentials.model,
          orderId: orderId || null,
          usage: {
            promptTokens: completion.promptTokens,
            completionTokens: completion.completionTokens,
            totalTokens: completion.totalTokens,
          },
        },
      })
    } catch (e: any) {
      await recordAiUsage({
        storeId: access.storeId,
        actorUserId: access.actorUserId,
        source: resolved.credentials.source,
        planCode: resolved.credentials.planCode,
        provider: resolved.credentials.provider,
        model: resolved.credentials.model,
        requestKind: 'assistant',
        resourceType: context.resourceType,
        resourceId: context.resourceId,
        outcome: 'failure',
        errorCode: 'provider',
      })
      return res.status(200).json({
        message: e?.message || 'AI request failed',
        result: false,
        data: null,
      })
    }
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
