import { createEmailVerifyToken } from '@/lib/auth'
import { resolveAppBaseUrl } from '@/lib/email/app-base-url'
import { sendSystemMail } from '@/lib/email/system-mail'

/** Issue a verification link and send it. Returns whether SMTP accepted the message. */
export async function sendUserVerifyEmail(user: {
  id: number
  email: string
  username?: string | null
}): Promise<boolean> {
  const baseUrl = resolveAppBaseUrl()
  if (!baseUrl) {
    console.error('[email-verify] APP_BASE_URL (or NEXT_PUBLIC_APP_URL) must be configured')
    return false
  }

  const token = await createEmailVerifyToken(user.id, user.email)
  const verifyUrl = `${baseUrl}/verify-email#token=${encodeURIComponent(token)}`
  const name = user.username || user.email
  const subject = 'Verify your CryptoPayServer email'
  const text = `Hi ${name},\n\nConfirm your email address (link valid for 24 hours):\n${verifyUrl}\n\nIf you did not create this account, ignore this email.`
  const html = `<p>Hi ${name},</p><p>Confirm your email address (link valid for 24 hours):</p><p><a href="${verifyUrl}">${verifyUrl}</a></p><p>If you did not create this account, ignore this email.</p>`

  return sendSystemMail({ to: user.email, subject, text, html })
}
