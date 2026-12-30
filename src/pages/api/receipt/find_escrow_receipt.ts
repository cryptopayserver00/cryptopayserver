import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit } from '@/lib/auth'
import { decisionReceiptEnvelope, loadReceiptPayouts } from '@/lib/escrow/decision'
import { isEscrowReceiptId } from '@/utils/escrow-receipt'

/** Public lookup of one signed escrow receipt by its unguessable id. */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (
      !(await rateLimit(req, res, {
        scope: 'pub-find-escrow-receipt',
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const id = req.query.id
    const row = isEscrowReceiptId(id)
      ? await prisma.escrow_decisions.findFirst({ where: { receipt_id: id, status: 1 } })
      : null
    if (!row) {
      return res.status(200).json({ message: 'Receipt not found', result: false, data: null })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        receipt: decisionReceiptEnvelope(row),
        payouts: await loadReceiptPayouts(row),
      },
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
