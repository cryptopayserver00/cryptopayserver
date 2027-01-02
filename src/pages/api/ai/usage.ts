import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import { loadAiAccessStatus } from '@/lib/ai'
import { loadAiUsageReport } from '@/lib/ai/usage-report'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.query.store_id,
      STORE_PERMISSION.ViewStores,
      req.query.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: 'rl-ai-usage',
        limit: 60,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const [report, accessStatus] = await Promise.all([
      loadAiUsageReport({
        storeId: access.storeId,
        range: req.query.range,
        source: req.query.source,
      }),
      loadAiAccessStatus(access.storeId, access.ownerUserId),
    ])

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        ...report,
        quota: accessStatus.quota,
        planCode: accessStatus.planCode,
        keyMode: accessStatus.keyMode,
        sourceMode: accessStatus.source,
        subscription: accessStatus.subscription,
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
