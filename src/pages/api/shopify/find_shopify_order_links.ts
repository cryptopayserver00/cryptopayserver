import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireAuthUserId, assertStoreOwnedByUser, forbidden } from '@/lib/auth'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const storeId = Number(req.query.store_id)
    if (!storeId) {
      return res.status(200).json({ message: 'Invalid storeId', result: false, data: null })
    }

    const userId = await requireAuthUserId(req, res, req.query.user_id)
    if (!userId) return

    if (
      !(await rateLimit(req, res, {
        scope: 'rl-find_shopify_order_links',
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }
    if (!(await assertStoreOwnedByUser(storeId, userId))) return forbidden(res)

    const rows = await prisma.shopify_order_links.findMany({
      where: { store_id: storeId, user_id: userId, status: 1 },
      orderBy: { id: 'desc' },
      take: 50,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: rows.map((r) => ({
        id: r.id,
        shopifyOrderId: r.shopify_order_id,
        shopifyOrderName: r.shopify_order_name,
        invoiceOrderId: String(r.invoice_order_id),
        amount: r.amount,
        currency: r.currency,
        checkoutUrl: r.checkout_url,
        linkStatus: r.link_status,
        createdAt: r.created_at,
      })),
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
