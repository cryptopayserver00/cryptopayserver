import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import {
  assertStoreOwnedByUser,
  forbidden,
  rateLimit,
  requireAuthUserId,
} from '@/lib/auth'
import { BigIsPositive, GenerateOrderIDByTime } from '@/utils/number'
import { formatInvoiceFiatAmount } from '@/utils/invoice-format'
import { signPublicResource } from '@/lib/security/public-token'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const userId = await requireAuthUserId(req, res, req.body.user_id)
    if (!userId) return
    if (!(await rateLimit(req, res, { scope: 'create-pay-button', limit: 40, windowMs: 15 * 60 * 1000 }))) return

    const storeId = Number(req.body.store_id)
    if (!storeId) return res.status(200).json({ message: 'Invalid storeId', result: false, data: null })
    if (!(await assertStoreOwnedByUser(storeId, userId))) return forbidden(res)

    const network = Number(req.body.network)
    if (network !== 1 && network !== 2) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }
    const name = String(req.body.name || '').trim()
    if (!name) return res.status(200).json({ message: 'Name required', result: false, data: null })
    if (req.body.amount == null || !BigIsPositive(req.body.amount)) {
      return res.status(200).json({ message: 'Invalid amount', result: false, data: null })
    }
    const currency = String(req.body.currency || '').trim().toUpperCase()
    if (!currency) return res.status(200).json({ message: 'Currency required', result: false, data: null })

    const publicId = GenerateOrderIDByTime()
    const row = await prisma.pay_buttons.create({
      data: {
        user_id: userId,
        store_id: storeId,
        network,
        public_id: publicId,
        name,
        description: String(req.body.description || '').slice(0, 500),
        amount: Number(formatInvoiceFiatAmount(req.body.amount, 2)),
        currency,
        default_chain_id: req.body.default_chain_id ? Number(req.body.default_chain_id) : null,
        default_crypto: req.body.default_crypto ? String(req.body.default_crypto) : null,
        button_text: String(req.body.button_text || 'Pay with crypto').slice(0, 64),
        status: 1,
      },
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: row.id,
        publicId: String(publicId),
        accessToken: signPublicResource('pay_button', publicId),
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
