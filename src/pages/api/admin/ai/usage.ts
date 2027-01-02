import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '../..'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { getOrCreatePlatformAiSettings } from '@/lib/ai/settings'
import { loadPlatformUsageTotals } from '@/lib/ai'
import { loadAiUsageReport } from '@/lib/ai/usage-report'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return
    if (
      !(await rateLimit(req, res, {
        scope: 'rl-admin-ai-usage',
        limit: 60,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const storeId = Number(req.query.store_id || 0)
    const [report, platform, month] = await Promise.all([
      loadAiUsageReport({
        storeId: storeId > 0 ? storeId : undefined,
        range: req.query.range,
        source: req.query.source,
        includeStoreNames: true,
      }),
      getOrCreatePlatformAiSettings(),
      loadPlatformUsageTotals(),
    ])

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        ...report,
        monthUsage: month,
        platformRequestLimit: platform.platform_monthly_request_limit,
        platformTokenLimit: platform.platform_monthly_token_limit,
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
