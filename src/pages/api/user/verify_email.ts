import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import {
  assertSameOrigin,
  consumeEmailVerifyTokenJti,
  rateLimit,
  verifyEmailVerifyToken,
} from '@/lib/auth'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!assertSameOrigin(req, res)) return

    if (!(await rateLimit(req, res, { scope: 'verify-email', limit: 20, windowMs: 60 * 60 * 1000 }))) {
      return
    }

    const token = String(req.body.token || '')
    if (!token) {
      return res.status(200).json({ message: 'Invalid or expired token', result: false, data: null })
    }

    const payload = await verifyEmailVerifyToken(token)
    if (!payload) {
      return res.status(200).json({ message: 'Invalid or expired token', result: false, data: null })
    }

    const user = await prisma.users.findFirst({
      where: {
        id: payload.userId,
        email: payload.email,
        status: 1,
      },
      select: {
        id: true,
        email: true,
        email_verified_at: true,
      },
    })

    if (!user) {
      return res.status(200).json({ message: 'Invalid or expired token', result: false, data: null })
    }

    if (user.email_verified_at) {
      return res.status(200).json({
        message: '',
        result: true,
        data: { alreadyVerified: true, email: user.email },
      })
    }

    if (!(await consumeEmailVerifyTokenJti(payload.jti))) {
      return res.status(200).json({ message: 'Invalid or expired token', result: false, data: null })
    }

    await prisma.users.update({
      where: { id: user.id },
      data: {
        email_verified_at: new Date(),
        email_verify_required: 0,
      },
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: { email: user.email },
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
