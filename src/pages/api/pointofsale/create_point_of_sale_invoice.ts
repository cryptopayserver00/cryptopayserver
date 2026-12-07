import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit } from '@/lib/auth'
import { readAccessToken, verifyPublicResource } from '@/lib/security/public-token'
import {
  createStoreInvoice,
  resolveDefaultPaymentMethod,
} from '@/lib/invoice/create-store-invoice'
import { BigIsPositive } from '@/utils/number'
import { formatInvoiceFiatAmount } from '@/utils/invoice-format'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    if (!(await rateLimit(req, res, { scope: 'pos-invoice', limit: 60, windowMs: 15 * 60 * 1000 }))) return

    const publicId = Number(req.body.public_id || req.body.point_of_sale_id)
    if (!publicId) return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    if (!verifyPublicResource('point_of_sale', publicId, readAccessToken(req))) {
      return res.status(403).json({ message: 'Invalid or missing access token', result: false, data: null })
    }

    const pos = await prisma.point_of_sales.findFirst({
      where: { public_id: publicId, status: 1 },
    })
    if (!pos) return res.status(200).json({ message: 'POS not found', result: false, data: null })

    const amountRaw = req.body.amount != null ? req.body.amount : pos.default_amount
    if (amountRaw == null || !BigIsPositive(amountRaw)) {
      return res.status(200).json({ message: 'Invalid amount', result: false, data: null })
    }

    const method = await resolveDefaultPaymentMethod({
      userId: pos.user_id,
      storeId: pos.store_id,
      network: pos.network,
      preferredChainId: pos.default_chain_id || Number(req.body.chain_id) || null,
      preferredCrypto: pos.default_crypto || req.body.crypto || null,
    })
    if (!method) {
      return res.status(200).json({
        message: 'No payment method configured for this POS app',
        result: false,
        data: null,
      })
    }

    const created = await createStoreInvoice({
      userId: pos.user_id,
      storeId: pos.store_id,
      chainId: method.chainId,
      network: pos.network,
      amount: Number(formatInvoiceFiatAmount(amountRaw, 2)),
      currency: pos.currency,
      crypto: method.crypto,
      description: `POS: ${pos.name}`,
      metadata: { source: 'point_of_sale', point_of_sale_public_id: String(pos.public_id) },
    })
    if (!created.ok) {
      return res.status(200).json({ message: created.message, result: false, data: null })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        orderId: String(created.orderId),
        accessToken: created.accessToken,
        checkoutUrl: created.checkoutUrl,
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
