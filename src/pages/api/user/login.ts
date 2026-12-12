import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import {
  assertSameOrigin,
  hashPassword,
  isEmailVerificationBlocking,
  rateLimit,
  setPending2faCookie,
  setSessionCookie,
  verifyPassword,
} from '@/lib/auth'
import { notifyAccountLogin } from '@/lib/notifications/notify'
import { tgUserLogin } from '@/lib/telegram'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    // Login CSRF: require same-origin so attackers cannot bind victim browsers to their account.
    if (!assertSameOrigin(req, res)) return

    if (!(await rateLimit(req, res, { scope: 'login', limit: 10, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const email = req.body.email
    if (!email) {
      return res.status(200).json({ message: 'Invalid email', result: false, data: null })
    }

    const password = req.body.password
    if (!password) {
      return res.status(200).json({ message: 'Invalid password', result: false, data: null })
    }

    const rawEmail = String(email).trim()
    const normalizedEmail = rawEmail.toLowerCase()
    const user = await prisma.users.findFirst({
      where: {
        status: 1,
        OR: [{ email: normalizedEmail }, ...(rawEmail !== normalizedEmail ? [{ email: rawEmail }] : [])],
      },
    })

    if (!user) {
      return res.status(200).json({ message: 'Invalid credentials', result: false, data: null })
    }

    const { ok, needsRehash } = await verifyPassword(password, user.password)
    if (!ok) {
      return res.status(200).json({ message: 'Invalid credentials', result: false, data: null })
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

    let passwordHash = user.password
    if (needsRehash) {
      passwordHash = await hashPassword(password)
      await prisma.users.update({
        where: { id: user.id },
        data: { password: passwordHash },
      })
    }

    // Require TOTP when authenticator is configured.
    // result:false — login is not complete; cookie holds pending state (not a success signal).
    // TG for 2FA accounts is sent from verify_2fa after the code succeeds.
    if (user.authenticator) {
      await setPending2faCookie(res, user.id)
      return res.status(200).json({
        message: 'Additional verification required',
        result: false,
        data: {
          requires2fa: true,
        },
      })
    }

    // Ops TG first (independent of in-app preference / DB).
    await tgUserLogin(user.email, 'password')
    await notifyAccountLogin(user.id, `New sign-in: ${new Date().toLocaleString()}`)

    await setSessionCookie(res, user.id, passwordHash)

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: user.id,
        email: user.email,
        username: user.username,
        requires2fa: false,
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
