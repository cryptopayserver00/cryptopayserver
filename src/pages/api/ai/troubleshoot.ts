import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'
import {
  AI_MAX_QUESTION_CHARS,
  TROUBLESHOOT_SYSTEM_PROMPT,
  buildTroubleshootContext,
  getOrCreatePlatformAiSettings,
  getOrCreateStoreAiSettings,
  looksLikeSecretPrompt,
  recordAiUsage,
  resolveAiCredentials,
  runAiCompletion,
} from '@/lib/ai'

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
        scope: `ai-troubleshoot:${access.actorUserId}`,
        limit: 20,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const question = String(req.body.question || 'Diagnose this store and server setup.').trim()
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
        source: store.key_mode === 'byok' ? 'byok' : 'platform',
        planCode: store.plan_code,
        provider: store.provider,
        model: store.model,
        requestKind: 'troubleshoot',
        outcome: 'denied',
        errorCode: 'access',
      })
      return res.status(200).json({ message: resolved.reason, result: false, data: null })
    }

    const context = await buildTroubleshootContext(access.storeId)
    const result = await runAiCompletion({
      credentials: resolved.credentials,
      storeId: access.storeId,
      actorUserId: access.actorUserId,
      requestKind: 'troubleshoot',
      resourceType: 'store',
      resourceId: context.resourceId,
      messages: [
        { role: 'system', content: TROUBLESHOOT_SYSTEM_PROMPT },
        { role: 'system', content: `Diagnostics context:\n${context.summary}` },
        { role: 'user', content: question },
      ],
    })

    await writeOperationLog({
      storeId: access.storeId,
      actorUserId: access.actorUserId,
      actorEmail: await resolveActorEmail(access.actorUserId),
      action: AUDIT_ACTION.AI_TROUBLESHOOT,
      category: AUDIT_CATEGORY.SYSTEM,
      resourceType: 'store',
      resourceId: access.storeId,
      summary: 'AI troubleshoot generated',
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: { answer: result.answer },
    })
  } catch (e: any) {
    console.error(e)
    return res.status(200).json({
      message: e?.message || 'Could not diagnose this setup',
      result: false,
      data: null,
    })
  }
}
