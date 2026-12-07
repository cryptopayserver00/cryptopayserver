import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { forbidden, rateLimit, requireAuth } from '@/lib/auth'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.PUT) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const session = await requireAuth(req, res)
    if (!session) return
    if (!(await rateLimit(req, res, { scope: 'update-pos', limit: 60, windowMs: 15 * 60 * 1000 }))) return

    const id = Number(req.body.id)
    if (!id) return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    const owned = await prisma.point_of_sales.findFirst({
      where: { id, user_id: session.userId, status: 1 },
      select: { id: true },
    })
    if (!owned) return forbidden(res)

    const data: Record<string, unknown> = {}
    if (req.body.name != null) data.name = String(req.body.name).trim()
    if (req.body.currency != null) data.currency = String(req.body.currency).toUpperCase()
    if (req.body.default_amount !== undefined) {
      data.default_amount =
        req.body.default_amount === '' || req.body.default_amount == null
          ? null
          : Number(req.body.default_amount)
    }
    if (req.body.default_chain_id !== undefined) {
      data.default_chain_id = req.body.default_chain_id ? Number(req.body.default_chain_id) : null
    }
    if (req.body.default_crypto !== undefined) {
      data.default_crypto = req.body.default_crypto ? String(req.body.default_crypto) : null
    }
    if (req.body.status != null) data.status = Number(req.body.status) === 2 ? 2 : 1

    await prisma.point_of_sales.update({ where: { id: owned.id }, data })
    return res.status(200).json({ message: '', result: true, data: null })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
