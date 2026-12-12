import { EMAIL } from '@/utils/email'

/** Send via instance SMTP_* env (password reset, email verify). Soft-fails when unset. */
export async function sendSystemMail(params: {
  to: string
  subject: string
  text: string
  html: string
}): Promise<boolean> {
  const smtpHost = process.env.SMTP_HOST
  const smtpUser = process.env.SMTP_USER
  const smtpPass = process.env.SMTP_PASS
  const smtpFrom = process.env.SMTP_FROM || smtpUser

  if (!smtpHost || !smtpUser || !smtpPass || !smtpFrom) {
    console.info('[system-mail] SMTP not configured; message not sent')
    return false
  }

  const port = Number(process.env.SMTP_PORT || 587)
  const secure = process.env.SMTP_SECURE === 'true' || port === 465
  return EMAIL.sendEmailCore(
    smtpHost,
    port,
    secure,
    smtpUser,
    smtpPass,
    smtpFrom,
    params.to,
    params.subject,
    params.text,
    params.html
  )
}
