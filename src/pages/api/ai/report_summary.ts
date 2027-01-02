import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'
import {
  REPORT_SUMMARY_SYSTEM_PROMPT,
  buildReportSummaryContext,
  getOrCreatePlatformAiSettings,
  getOrCreateStoreAiSettings,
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
        scope: `ai-report-summary:${access.actorUserId}`,
        limit: 20,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const network = Number(req.body.network)
    const startMs = Number(req.body.start_date)
    const endMs = Number(req.body.end_date)
    if (!network || !Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs > endMs) {
      return res.status(200).json({ message: 'Invalid report range', result: false, data: null })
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
        requestKind: 'report_summary',
        outcome: 'denied',
        errorCode: 'access',
      })
      return res.status(200).json({ message: resolved.reason, result: false, data: null })
    }

    const context = await buildReportSummaryContext({
      storeId: access.storeId,
      network,
      startMs,
      endMs,
      status: String(req.body.status || ''),
    })
    const result = await runAiCompletion({
      credentials: resolved.credentials,
      storeId: access.storeId,
      actorUserId: access.actorUserId,
      requestKind: 'report_summary',
      resourceType: 'report',
      resourceId: context.resourceId,
      messages: [
        { role: 'system', content: REPORT_SUMMARY_SYSTEM_PROMPT },
        { role: 'system', content: `Report aggregates:\n${context.summary}` },
        { role: 'user', content: 'Summarize this reporting period for the merchant.' },
      ],
    })

    await writeOperationLog({
      storeId: access.storeId,
      actorUserId: access.actorUserId,
      actorEmail: await resolveActorEmail(access.actorUserId),
      action: AUDIT_ACTION.AI_REPORT_SUMMARY,
      category: AUDIT_CATEGORY.SYSTEM,
      resourceType: 'report',
      resourceId: context.resourceId,
      summary: 'AI report summary generated',
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: { summary: result.answer },
    })
  } catch (e: any) {
    console.error(e)
    return res.status(200).json({
      message: e?.message || 'Could not summarize this report',
      result: false,
      data: null,
    })
  }
}
