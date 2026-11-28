import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireOwnedStore } from '@/lib/auth'
import { resolveInvoiceCryptoDecimals } from '@/lib/security/invoice-price'
import { formatPayoutCryptoAmount } from '@/lib/security/payout-price'
import { formatInvoiceFiatAmount } from '@/utils/invoice-format'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const owned = await requireOwnedStore(req, res, req.query.store_id, req.query.user_id)
    if (!owned) return

    if (!(await rateLimit(req, res, { scope: 'rl-find_payout', limit: 120, windowMs: 15 * 60 * 1000 }))) {
      return
    }
    const storeId = owned.storeId

    const network = Number(req.query.network)
    if (!network) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    const payoutStatus = req.query.payout_status

    const payouts = await prisma.payouts.findMany({
      where: {
        payout_status: String(payoutStatus),
        store_id: storeId,
        network: network,
        status: 1,
      },
      orderBy: {
        updated_at: 'desc',
      },
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: payouts.map((item) => {
        const decimals = resolveInvoiceCryptoDecimals({
          crypto: item.crypto,
          chainId: item.chain_id,
          network: item.network,
        })
        return {
          id: item.id,
          userId: item.user_id,
          chainId: item.chain_id,
          address: item.address,
          storeId: item.store_id,
          network: item.network,
          payoutStatus: item.payout_status,
          status: item.status,
          payoutId: item.payout_id,
          externalPaymentId: item.external_payment_id,
          sourceType: item.source_type,
          currency: item.currency,
          amount: formatInvoiceFiatAmount(item.amount),
          crypto: item.crypto,
          cryptoAmount: formatPayoutCryptoAmount(item.crypto_amount, decimals),
          cryptoDecimals: decimals,
          tx: item.tx,
          createdAt: item.created_at,
          updatedAt: item.updated_at,
        }
      }),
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
