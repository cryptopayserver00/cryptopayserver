import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { assertSameOrigin, hashPassword, rateLimit, validatePasswordStrength } from '@/lib/auth'
import { sendUserVerifyEmail } from '@/lib/email/send-verify-email'
import { tgNewUserRegistered } from '@/lib/telegram'

export default async function handle(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!assertSameOrigin(req, res)) return

    if (!(await rateLimit(req, res, { scope: 'register', limit: 5, windowMs: 60 * 60 * 1000 }))) {
      return
    }

    if (
      process.env.DISABLE_PUBLIC_REGISTRATION === 'true' ||
      process.env.NEXT_PUBLIC_DISABLE_PUBLIC_REGISTRATION === 'true'
    ) {
      return res.status(403).json({
        message: 'Public registration is disabled',
        result: false,
        data: null,
      })
    }

    const email = req.body.email
    if (!email) {
      return res.status(200).json({ message: 'Invalid email', result: false, data: null })
    }

    const password = req.body.password
    if (!password) {
      return res.status(200).json({ message: 'Invalid password', result: false, data: null })
    }

    const passwordError = validatePasswordStrength(String(password))
    if (passwordError) {
      return res.status(200).json({ message: passwordError, result: false, data: null })
    }

    const username = req.body.username
    const cryptoPassword = await hashPassword(password)

    const normalizedEmail = String(email).trim().toLowerCase()
    // Reject active and soft-deleted emails so re-registration cannot revive invites.
    const existing = await prisma.users.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { email: String(email).trim() }],
      },
      select: { id: true },
    })
    if (existing) {
      // Same outer shape as other failures — avoid a distinct success path for enumeration.
      return res
        .status(200)
        .json({ message: 'Unable to create account with that email', result: false, data: null })
    }

    const user = await prisma.users.create({
      data: {
        email: normalizedEmail,
        username: username ? username : '',
        password: cryptoPassword,
        profile_picture_url: '',
        authenticator: '',
        status: 1,
        email_verify_required: 1,
        email_verified_at: null,
      },
    })

    await tgNewUserRegistered(normalizedEmail)

    // Soft-fail if SMTP is missing — account exists; user can resend from /verify-email.
    try {
      await sendUserVerifyEmail({
        id: user.id,
        email: user.email,
        username: user.username,
      })
    } catch (e) {
      console.error('[create_user] verify email send failed:', e)
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        emailVerificationRequired: true,
        email: normalizedEmail,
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
