import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import {
  assertSameOrigin,
  consumeLoginCode,
  isEmailVerificationBlocking,
  rateLimit,
  setSessionCookie,
} from '@/lib/auth'
import { notifyAccountLogin } from '@/lib/notifications/notify'
import { tgUserLogin } from '@/lib/telegram'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!assertSameOrigin(req, res)) return

    if (!(await rateLimit(req, res, { scope: 'consume-login-code', limit: 20, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const code = String(req.body.code || '')
    const userId = await consumeLoginCode(code)
    if (!userId) {
      return res.status(200).json({
        message: 'Invalid or expired login code',
        result: false,
        data: null,
      })
    }

    const user = await prisma.users.findFirst({
      where: { id: userId, status: 1 },
    })
    if (!user) {
      return res.status(200).json({
        message: 'Invalid or expired login code',
        result: false,
        data: null,
      })
    }

    if (isEmailVerificationBlocking(user)) {
      return res.status(200).json({
        message: 'Please verify your email before signing in',
        result: false,
        data: {
          requiresEmailVerification: true,
          email: user.email,
        },
      })
    }

    await tgUserLogin(user.email, 'login-code')
    await notifyAccountLogin(user.id, `Signed in with a login code: ${new Date().toLocaleString()}`)

    // Login codes are issued from an already-authenticated device — skip TOTP here.
    await setSessionCookie(res, user.id, user.password)

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: user.id,
        email: user.email,
        username: user.username,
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
