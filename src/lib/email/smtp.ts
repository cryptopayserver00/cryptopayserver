import nodemailer from 'nodemailer'

/** Low-level SMTP send used by store rules and system mailers. */
export async function sendSmtpMail(params: {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
  from: string
  to: string
  subject: string
  text: string
  html?: string
  fromName?: string
}): Promise<boolean> {
  const transporter = nodemailer.createTransport({
    host: params.host,
    port: params.port,
    secure: params.secure,
    auth: {
      user: params.user,
      pass: params.pass,
    },
  })

  const fromName = String(params.fromName || 'CryptoPayServer').replace(/[\r\n"<>]/g, '')
  try {
    await transporter.verify()
    await transporter.sendMail({
      from: `"${fromName}" <${params.from}>`,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html || undefined,
    })
    return true
  } catch (e) {
    console.error('Error sending email:', e)
    return false
  }
}
