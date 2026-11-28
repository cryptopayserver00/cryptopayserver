import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { requireCronSecret, withCronLock } from '@/lib/auth'
import { WEBHOOK } from '@/utils/webhook'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!requireCronSecret(req, res)) return

    const locked = await withCronLock('schedule_webhook_retry', 55_000, async () => {
      console.info('Schedule Webhook Retry')
      return WEBHOOK.retryDueDeliveries(50)
    })

    if (!locked.acquired) {
      return res.status(200).json({ message: 'skipped: lock held', result: true, data: null })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: locked.result,
    })
  } catch (e: any) {
    // Missing migration table must not take down cron / look like settlement failure.
    const code = e?.code || e?.meta?.code
    if (code === 'P2021') {
      console.warn(
        '[schedule_webhook_retry] webhook_deliveries table missing — run prisma migrate deploy'
      )
      return res.status(200).json({
        message: 'skipped: webhook_deliveries table missing',
        result: true,
        data: null,
      })
    }
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
