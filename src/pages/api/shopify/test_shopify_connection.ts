import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireAuth, forbidden } from '@/lib/auth'
import { testShopifyConnection } from '@/lib/shopify/admin'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const session = await requireAuth(req, res)
    if (!session) return

    if (!(await rateLimit(req, res, { scope: 'shopify-test', limit: 20, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const id = Number(req.body.id)
    if (!id) {
      return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    }

    const setting = await prisma.shopify_settings.findFirst({
      where: { id, user_id: session.userId, status: 1 },
    })
    if (!setting) return forbidden(res)

    const result = await testShopifyConnection(setting)
    return res.status(200).json({
      message: result.message,
      result: result.ok,
      data: result.ok
        ? {
            shopName: result.shop?.name,
            domain: result.shop?.domain,
            currency: result.shop?.currency,
            email: result.shop?.email,
          }
        : null,
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
