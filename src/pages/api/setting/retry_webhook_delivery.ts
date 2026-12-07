import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import { WEBHOOK } from '@/utils/webhook'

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
      STORE_PERMISSION.ModifyWebhooks,
      req.body.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: `retry_webhook_delivery:${access.userId}`,
        limit: 30,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const { storeId } = access
    const id = Number(req.body.id)
    if (!id) {
      return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    }

    // Confirm ownership before retry (retryDeliveryById also filters by storeId).
    const owned = await prisma.webhook_deliveries.findFirst({
      where: { id, store_id: storeId, status: 1 },
      select: { id: true, delivery_status: true },
    })
    if (!owned) {
      return res.status(200).json({ message: 'Delivery not found', result: false, data: null })
    }

    const result = await WEBHOOK.retryDeliveryById(id, storeId)
    if (!result.ok) {
      return res.status(200).json({
        message: result.message || 'Retry failed',
        result: false,
        data: null,
      })
    }

    const refreshed = await prisma.webhook_deliveries.findFirst({
      where: { id, store_id: storeId },
      select: {
        id: true,
        delivery_status: true,
        attempts: true,
        last_error: true,
        next_retry_at: true,
        delivered_at: true,
        updated_at: true,
      },
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: refreshed
        ? {
            id: refreshed.id,
            deliveryStatus: refreshed.delivery_status,
            attempts: refreshed.attempts,
            lastError: refreshed.last_error,
            nextRetryAt: refreshed.next_retry_at,
            deliveredAt: refreshed.delivered_at,
            updatedAt: refreshed.updated_at,
          }
        : null,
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
