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
    if (!(await rateLimit(req, res, { scope: 'crowdfund-invoice', limit: 40, windowMs: 15 * 60 * 1000 }))) return

    const publicId = Number(req.body.public_id || req.body.crowdfund_id)
    if (!publicId) return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    if (!verifyPublicResource('crowdfund', publicId, readAccessToken(req))) {
      return res.status(403).json({ message: 'Invalid or missing access token', result: false, data: null })
    }

    const campaign = await prisma.crowdfunds.findFirst({
      where: { public_id: publicId, status: 1 },
    })
    if (!campaign) {
      return res.status(200).json({ message: 'Crowdfund not found', result: false, data: null })
    }

    if (req.body.amount == null || !BigIsPositive(req.body.amount)) {
      return res.status(200).json({ message: 'Invalid amount', result: false, data: null })
    }

    const method = await resolveDefaultPaymentMethod({
      userId: campaign.user_id,
      storeId: campaign.store_id,
      network: campaign.network,
      preferredChainId: campaign.default_chain_id || Number(req.body.chain_id) || null,
      preferredCrypto: campaign.default_crypto || req.body.crypto || null,
    })
    if (!method) {
      return res.status(200).json({
        message: 'No payment method configured for this crowdfund',
        result: false,
        data: null,
      })
    }

    const created = await createStoreInvoice({
      userId: campaign.user_id,
      storeId: campaign.store_id,
      chainId: method.chainId,
      network: campaign.network,
      amount: Number(formatInvoiceFiatAmount(req.body.amount, 2)),
      currency: campaign.currency,
      crypto: method.crypto,
      description: `Crowdfund: ${campaign.title}`,
      buyerEmail: req.body.email ? String(req.body.email) : undefined,
      metadata: {
        source: 'crowdfund',
        crowdfund_public_id: String(campaign.public_id),
      },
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
