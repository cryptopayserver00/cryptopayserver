import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import {
  assertSameOrigin,
  clearPending2faCookie,
  getPending2faFromRequest,
  isEmailVerificationBlocking,
  rateLimit,
  setSessionCookie,
} from '@/lib/auth'
import { decryptAndUpgrade } from '@/lib/crypto/secrets'
import { notifyAccountLogin } from '@/lib/notifications/notify'
import { tgUserLogin } from '@/lib/telegram'
import { VerifyAuthenticator } from '@/utils/totp'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!assertSameOrigin(req, res)) return

    if (!(await rateLimit(req, res, { scope: 'verify-2fa', limit: 15, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const pending = await getPending2faFromRequest(req)
    if (!pending) {
      return res.status(401).json({ message: '2FA session expired', result: false, data: null })
    }

    const code = String(req.body.code || '')
      .replace(/\s+/g, '')
      .trim()
    if (!/^\d{6}$/.test(code)) {
      return res.status(200).json({ message: 'Invalid code', result: false, data: null })
    }

    const user = await prisma.users.findFirst({
      where: { id: pending.userId, status: 1 },
    })

    if (!user?.authenticator) {
      return res.status(200).json({ message: '2FA not configured', result: false, data: null })
    }

    const { plaintext: totpSecret, upgraded } = decryptAndUpgrade(user.authenticator)
    if (upgraded) {
      await prisma.users.update({
        where: { id: user.id },
        data: { authenticator: upgraded },
      })
    }

    if (!VerifyAuthenticator(code, totpSecret)) {
      return res.status(200).json({ message: 'Invalid code', result: false, data: null })
    }

    if (isEmailVerificationBlocking(user)) {
      clearPending2faCookie(res)
      return res.status(200).json({
        message: 'Please verify your email before signing in',
        result: false,
        data: {
          requiresEmailVerification: true,
          email: user.email,
        },
      })
    }

    // Ops TG first (independent of in-app preference / DB).
    await tgUserLogin(user.email, '2fa')
    await notifyAccountLogin(user.id, `New sign-in (2FA): ${new Date().toLocaleString()}`)

    clearPending2faCookie(res)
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
