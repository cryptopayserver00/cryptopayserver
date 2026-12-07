import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit } from '@/lib/auth'
import { readAccessToken, verifyPublicResource } from '@/lib/security/public-token'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    if (!(await rateLimit(req, res, { scope: 'crowdfund-public', limit: 120, windowMs: 15 * 60 * 1000 }))) return

    const publicId = Number(req.query.public_id || req.query.id)
    if (!publicId) return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    if (!verifyPublicResource('crowdfund', publicId, readAccessToken(req))) {
      return res.status(403).json({ message: 'Invalid or missing access token', result: false, data: null })
    }

    const campaign = await prisma.crowdfunds.findFirst({
      where: { public_id: publicId, status: 1 },
    })
    if (!campaign) {
      return res.status(200).json({ message: 'Not found', result: false, data: null })
    }

    const progress =
      campaign.goal_amount > 0
        ? Math.min(100, Math.round((campaign.raised_amount / campaign.goal_amount) * 100))
        : 0

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        publicId: String(campaign.public_id),
        title: campaign.title,
        description: campaign.description,
        goalAmount: campaign.goal_amount,
        raisedAmount: campaign.raised_amount,
        progress,
        currency: campaign.currency,
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
