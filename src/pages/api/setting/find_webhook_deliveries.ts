import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'

const ALLOWED_STATUS = new Set(['pending', 'delivered', 'failed'])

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
        scope: 'rl-find_webhook_deliveries',
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const { storeId } = access
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(50, Math.max(1, Number(req.query.page_size) || 20))
    const statusFilter = String(req.query.delivery_status || '').trim().toLowerCase()
    const webhookSettingId = Number(req.query.webhook_setting_id) || 0
    const eventFilter = String(req.query.event || '').trim()

    const where: Record<string, unknown> = {
      store_id: storeId,
      status: 1,
    }
    if (ALLOWED_STATUS.has(statusFilter)) {
      where.delivery_status = statusFilter
    }
    if (webhookSettingId > 0) {
      where.webhook_setting_id = webhookSettingId
    }
    if (eventFilter) {
      where.event = eventFilter
    }

    const [total, rows] = await Promise.all([
      prisma.webhook_deliveries.count({ where }),
      prisma.webhook_deliveries.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          store_id: true,
          webhook_setting_id: true,
          event: true,
          payload_url: true,
          delivery_status: true,
          attempts: true,
          last_error: true,
          next_retry_at: true,
          delivered_at: true,
          created_at: true,
          updated_at: true,
          // Never return secret or full payload body to the browser by default.
        },
      }),
    ])

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        total,
        page,
        pageSize,
        items: rows.map((row) => ({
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
          canRetry: row.delivery_status === 'failed' || row.delivery_status === 'pending',
        })),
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
