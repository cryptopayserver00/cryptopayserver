import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { assertSameOrigin, getSessionFromRequest, rateLimit } from '@/lib/auth'
import { sendUserVerifyEmail } from '@/lib/email/send-verify-email'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!assertSameOrigin(req, res)) return

    if (!(await rateLimit(req, res, { scope: 'verify-email-send', limit: 5, windowMs: 60 * 60 * 1000 }))) {
      return
    }

    // Always succeed outwardly to avoid account enumeration on the public path.
    const success = {
      message: '',
      result: true,
      data: { sent: true },
    }

    const session = await getSessionFromRequest(req)
    let user:
      | {
          id: number
          email: string
          username: string
          email_verified_at: Date | null
        }
      | null = null

    if (session) {
      user = await prisma.users.findFirst({
        where: { id: session.userId, status: 1 },
        select: { id: true, email: true, username: true, email_verified_at: true },
      })
    } else {
      const email = String(req.body.email || '')
        .trim()
        .toLowerCase()
      if (!email) {
        return res.status(200).json({ message: 'Invalid email', result: false, data: null })
      }
      user = await prisma.users.findFirst({
        where: { email, status: 1 },
        select: { id: true, email: true, username: true, email_verified_at: true },
      })
    }

    if (!user) {
      return res.status(200).json(success)
    }

    if (user.email_verified_at) {
      return res.status(200).json({
        message: '',
        result: true,
        data: { alreadyVerified: true },
      })
    }

    try {
      await sendUserVerifyEmail(user)
    } catch (e) {
      console.error('[send_verify_email] failed:', e)
    }

    return res.status(200).json(success)
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
