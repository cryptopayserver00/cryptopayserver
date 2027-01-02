import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '../..'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'
import {
  RISK_ASSIST_SYSTEM_PROMPT,
  buildRiskHoldContext,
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
        scope: `admin-ai-risk-assist:${admin.userId}`,
        limit: 30,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const invoiceId = Number(req.body.invoice_id)
    if (!invoiceId) {
      return res.status(200).json({ message: 'Invalid invoice', result: false, data: null })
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
        requestKind: 'risk_assist',
        outcome: 'denied',
        errorCode: 'access',
      })
      return res.status(200).json({ message: resolved.reason, result: false, data: null })
    }

    const context = await buildRiskHoldContext(invoiceId)
    const result = await runAiCompletion({
      credentials: resolved.credentials,
      storeId: context.storeId,
      actorUserId: admin.userId,
      requestKind: 'risk_assist',
      resourceType: 'invoice',
      resourceId: context.resourceId,
      messages: [
        { role: 'system', content: RISK_ASSIST_SYSTEM_PROMPT },
        { role: 'system', content: `Risk hold context:\n${context.summary}` },
        { role: 'user', content: 'Review this hold and recommend allow, keep reviewing, or reject.' },
      ],
    })

    await writeOperationLog({
      storeId: context.storeId,
      actorUserId: admin.userId,
      actorEmail: await resolveActorEmail(admin.userId),
      action: AUDIT_ACTION.AI_RISK_ASSIST,
      category: AUDIT_CATEGORY.SYSTEM,
      resourceType: 'invoice',
      resourceId: invoiceId,
      summary: 'AI risk hold assist generated',
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: { advice: result.answer },
    })
  } catch (e: any) {
    console.error(e)
    return res.status(200).json({
      message: e?.message || 'Could not review this hold',
      result: false,
      data: null,
    })
  }
}
