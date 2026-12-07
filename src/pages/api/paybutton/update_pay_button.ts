import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { forbidden, rateLimit, requireAuth } from '@/lib/auth'
import { BigIsPositive } from '@/utils/number'
import { formatInvoiceFiatAmount } from '@/utils/invoice-format'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.PUT) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const session = await requireAuth(req, res)
    if (!session) return
    if (!(await rateLimit(req, res, { scope: 'update-pay-button', limit: 60, windowMs: 15 * 60 * 1000 }))) return

    const id = Number(req.body.id)
    if (!id) return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    const owned = await prisma.pay_buttons.findFirst({
      where: { id, user_id: session.userId, status: 1 },
      select: { id: true },
    })
    if (!owned) return forbidden(res)

    const data: Record<string, unknown> = {}
    if (req.body.name != null) data.name = String(req.body.name).trim()
    if (req.body.description != null) data.description = String(req.body.description).slice(0, 500)
    if (req.body.amount != null) {
      if (!BigIsPositive(req.body.amount)) {
        return res.status(200).json({ message: 'Invalid amount', result: false, data: null })
      }
      data.amount = Number(formatInvoiceFiatAmount(req.body.amount, 2))
    }
    if (req.body.currency != null) data.currency = String(req.body.currency).toUpperCase()
    if (req.body.button_text != null) data.button_text = String(req.body.button_text).slice(0, 64)
    if (req.body.default_chain_id !== undefined) {
      data.default_chain_id = req.body.default_chain_id ? Number(req.body.default_chain_id) : null
    }
    if (req.body.default_crypto !== undefined) {
      data.default_crypto = req.body.default_crypto ? String(req.body.default_crypto) : null
    }
    if (req.body.status != null) data.status = Number(req.body.status) === 2 ? 2 : 1

    await prisma.pay_buttons.update({ where: { id: owned.id }, data })
    return res.status(200).json({ message: '', result: true, data: null })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
