import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  createLoginCodeForUser,
  formatLoginCode,
  LOGIN_CODE_TTL_SECONDS,
  rateLimit,
  requireAuth,
} from '@/lib/auth'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const session = await requireAuth(req, res)
    if (!session) return

    if (
      !(await rateLimit(req, res, {
        scope: `create-login-code:${session.userId}`,
        limit: 20,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const { code, expiresAt } = await createLoginCodeForUser(session.userId)

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        code: formatLoginCode(code),
        rawCode: code,
        expiresAt,
        ttlSeconds: LOGIN_CODE_TTL_SECONDS,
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
