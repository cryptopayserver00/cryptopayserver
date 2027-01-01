import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '../..'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { ORDER_STATUS } from '@/packages/constants'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return
    if (!(await rateLimit(req, res, { scope: 'rl-admin-risk-holds', limit: 120, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const rows = await prisma.invoices.findMany({
      where: {
        status: 1,
        order_status: ORDER_STATUS.Processing,
        aml_status: { in: ['review', 'blocked', 'unavailable'] },
      },
      orderBy: { updated_at: 'desc' },
      take: 100,
      select: {
        id: true,
        store_id: true,
        order_id: true,
        chain_id: true,
        network: true,
        crypto: true,
        crypto_amount: true,
        hash: true,
        from_address: true,
        to_address: true,
        aml_status: true,
        aml_reason: true,
        aml_screened_at: true,
        created_at: true,
      },
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        holds: rows.map((row) => ({
          id: row.id,
          storeId: row.store_id,
          orderId: String(row.order_id),
          chainId: row.chain_id,
          network: row.network,
          crypto: row.crypto,
          cryptoAmount: row.crypto_amount,
          hash: row.hash,
          fromAddress: row.from_address,
          toAddress: row.to_address,
          amlStatus: row.aml_status,
          amlReason: row.aml_reason,
          screenedAt: row.aml_screened_at,
        })),
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
