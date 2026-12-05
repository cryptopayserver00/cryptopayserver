import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.query.store_id,
      STORE_PERMISSION.ManagePayouts,
      req.query.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: 'rl-find_multisig_proposals',
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const network = Number(req.query.network)
    if (network !== 1 && network !== 2) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    const payoutId = req.query.payout_id ? Number(req.query.payout_id) : null

    const rows = await prisma.payout_tx_proposals.findMany({
      where: {
        store_id: access.storeId,
        network,
        status: 1,
        ...(payoutId ? { payout_id: payoutId } : {}),
      },
      orderBy: { id: 'desc' },
      take: 50,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: rows.map((row) => {
        let signatures: unknown[] = []
        try {
          signatures = JSON.parse(row.signatures || '[]')
        } catch {
          signatures = []
        }
        return {
          id: row.id,
          payoutId: row.payout_id,
          chainId: row.chain_id,
          fromAddress: row.from_address,
          toAddress: row.to_address,
          crypto: row.crypto,
          cryptoAmount: row.crypto_amount,
          permissionId: row.permission_id,
          threshold: row.threshold,
          proposalStatus: row.proposal_status,
          signatureCount: Array.isArray(signatures) ? signatures.length : 0,
          signatures,
          tx: row.tx,
          lastError: row.last_error,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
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
