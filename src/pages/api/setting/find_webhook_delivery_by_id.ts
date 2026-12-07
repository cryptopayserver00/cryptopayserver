import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'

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
      STORE_PERMISSION.ModifyWebhooks,
      req.query.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: 'rl-find_webhook_delivery_by_id',
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const id = Number(req.query.id)
    if (!id) {
      return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    }

    const row = await prisma.webhook_deliveries.findFirst({
      where: {
        id,
        store_id: access.storeId,
        status: 1,
      },
    })
    if (!row) {
      return res.status(200).json({ message: 'Delivery not found', result: false, data: null })
    }

    let payloadPreview: unknown = null
    try {
      const parsed = JSON.parse(row.payload)
      const raw = JSON.stringify(parsed)
      payloadPreview = raw.length > 4000 ? `${raw.slice(0, 4000)}…` : parsed
    } catch {
      payloadPreview = null
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: row.id,
        storeId: row.store_id,
        webhookSettingId: row.webhook_setting_id,
        event: row.event,
        payloadUrl: row.payload_url,
        deliveryStatus: row.delivery_status,
        attempts: row.attempts,
        lastError: row.last_error,
        nextRetryAt: row.next_retry_at,
        deliveredAt: row.delivered_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        payloadPreview,
        canRetry: row.delivery_status === 'failed' || row.delivery_status === 'pending',
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
