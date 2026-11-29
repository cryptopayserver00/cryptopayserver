import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { getLoginCodeRecord, rateLimit, requireAuth } from '@/lib/auth'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    res.setHeader('Cache-Control', 'no-store')

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const session = await requireAuth(req, res)
    if (!session) return

    if (
      !(await rateLimit(req, res, {
        scope: `login-code-status:${session.userId}`,
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const code = String(req.query.code || '')
    const record = await getLoginCodeRecord(code)
    if (!record || record.userId !== session.userId) {
      return res.status(200).json({
        message: '',
        result: true,
        data: { status: 'expired' },
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        status: record.used ? 'used' : 'pending',
        expiresAt: record.expiresAt,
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
