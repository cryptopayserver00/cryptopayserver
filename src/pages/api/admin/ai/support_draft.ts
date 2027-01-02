import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '../..'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'
import {
  SUPPORT_DRAFT_SYSTEM_PROMPT,
  buildSupportDraftContext,
  recordAiUsage,
  resolvePlatformAiCredentials,
  runAiCompletion,
} from '@/lib/ai'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return
    if (
      !(await rateLimit(req, res, {
        scope: `admin-ai-support-draft:${admin.userId}`,
        limit: 30,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const conversationId = Number(req.body.conversation_id)
    if (!conversationId) {
      return res.status(200).json({ message: 'Invalid conversation', result: false, data: null })
    }

    const resolved = await resolvePlatformAiCredentials()
    if (!resolved.ok) {
      await recordAiUsage({
        storeId: 0,
        actorUserId: admin.userId,
        source: 'platform',
        planCode: 'none',
        provider: 'openai_compatible',
        model: 'unknown',
        requestKind: 'support_draft',
        outcome: 'denied',
        errorCode: 'access',
      })
      return res.status(200).json({ message: resolved.reason, result: false, data: null })
    }

    const context = await buildSupportDraftContext(conversationId)
    const result = await runAiCompletion({
      credentials: resolved.credentials,
      storeId: context.storeId,
      actorUserId: admin.userId,
      requestKind: 'support_draft',
      resourceType: 'support_conversation',
      resourceId: context.resourceId,
      messages: [
        { role: 'system', content: SUPPORT_DRAFT_SYSTEM_PROMPT },
        { role: 'system', content: `Support context (secrets redacted):\n${context.summary}` },
        { role: 'user', content: 'Draft a reply for the human agent to review.' },
      ],
    })

    if (context.storeId) {
      await writeOperationLog({
        storeId: context.storeId,
        actorUserId: admin.userId,
        actorEmail: await resolveActorEmail(admin.userId),
        action: AUDIT_ACTION.AI_SUPPORT_DRAFT,
        category: AUDIT_CATEGORY.SYSTEM,
        resourceType: 'support_conversation',
        resourceId: conversationId,
        summary: 'AI support draft generated',
        req,
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: { draft: result.answer },
    })
  } catch (e: any) {
    console.error(e)
    return res.status(200).json({
      message: e?.message || 'Could not draft a reply',
      result: false,
      data: null,
    })
  }
}
