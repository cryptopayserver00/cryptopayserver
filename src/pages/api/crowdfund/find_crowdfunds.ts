import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { assertStoreOwnedByUser, forbidden, rateLimit, requireAuthUserId } from '@/lib/auth'
import { signPublicResource } from '@/lib/security/public-token'
import { SITE_URL } from '@/packages/constants/general'

function baseUrl() {
  return (
    SITE_URL ||
    String(process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || '')
      .trim()
      .replace(/\/$/, '')
  )
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const storeId = Number(req.query.store_id)
    const userId = await requireAuthUserId(req, res, req.query.user_id)
    if (!userId) return
    if (!storeId) return res.status(200).json({ message: 'Invalid storeId', result: false, data: null })
    if (!(await rateLimit(req, res, { scope: 'rl-find_crowdfunds', limit: 120, windowMs: 15 * 60 * 1000 }))) return
    if (!(await assertStoreOwnedByUser(storeId, userId))) return forbidden(res)

    const network = Number(req.query.network)
    const rows = await prisma.crowdfunds.findMany({
      where: {
        store_id: storeId,
        user_id: userId,
        status: 1,
        ...(network === 1 || network === 2 ? { network } : {}),
      },
      orderBy: { id: 'desc' },
    })
    const origin = baseUrl()
    return res.status(200).json({
      message: '',
      result: true,
      data: rows.map((r) => {
        const token = signPublicResource('crowdfund', r.public_id)
        const path = `/crowdfund/${r.public_id}?t=${encodeURIComponent(token)}`
        const progress =
          r.goal_amount > 0 ? Math.min(100, Math.round((r.raised_amount / r.goal_amount) * 100)) : 0
        return {
          id: r.id,
          publicId: String(r.public_id),
          title: r.title,
          description: r.description,
          goalAmount: r.goal_amount,
          raisedAmount: r.raised_amount,
          progress,
          currency: r.currency,
          network: r.network,
          defaultChainId: r.default_chain_id,
          defaultCrypto: r.default_crypto,
          shareUrl: origin ? `${origin}${path}` : path,
        }
      }),
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
