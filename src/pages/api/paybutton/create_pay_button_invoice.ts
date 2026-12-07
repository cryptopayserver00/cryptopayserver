import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit } from '@/lib/auth'
import { readAccessToken, verifyPublicResource } from '@/lib/security/public-token'
import {
  createStoreInvoice,
  resolveDefaultPaymentMethod,
} from '@/lib/invoice/create-store-invoice'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    if (!(await rateLimit(req, res, { scope: 'paybutton-invoice', limit: 40, windowMs: 15 * 60 * 1000 }))) return

    const publicId = Number(req.body.public_id || req.body.pay_button_id)
    if (!publicId) return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    if (!verifyPublicResource('pay_button', publicId, readAccessToken(req))) {
      return res.status(403).json({ message: 'Invalid or missing access token', result: false, data: null })
    }

    const button = await prisma.pay_buttons.findFirst({
      where: { public_id: publicId, status: 1 },
    })
    if (!button) return res.status(200).json({ message: 'Pay button not found', result: false, data: null })

    const method = await resolveDefaultPaymentMethod({
      userId: button.user_id,
      storeId: button.store_id,
      network: button.network,
      preferredChainId: button.default_chain_id || Number(req.body.chain_id) || null,
      preferredCrypto: button.default_crypto || req.body.crypto || null,
    })
    if (!method) {
      return res.status(200).json({
        message: 'No payment method configured for this pay button',
        result: false,
        data: null,
      })
    }

    const created = await createStoreInvoice({
      userId: button.user_id,
      storeId: button.store_id,
      chainId: method.chainId,
      network: button.network,
      amount: button.amount,
      currency: button.currency,
      crypto: method.crypto,
      description: button.description || button.name,
      buyerEmail: req.body.email ? String(req.body.email) : undefined,
      metadata: { source: 'pay_button', pay_button_public_id: String(button.public_id) },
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
