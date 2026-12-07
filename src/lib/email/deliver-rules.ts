import { prisma } from '@/lib/prisma'
import { decryptAndUpgrade } from '@/lib/crypto/secrets'
import { assertSafeHostname, isAllowedSmtpPort } from '@/lib/security/safe-url'
import { EMAIL_RULE_TRIGGER, type EmailRuleTriggerId } from '@/packages/constants'
import { sendSmtpMail } from '@/lib/email/smtp'
import { IsValidEmail } from '@/utils/verify'

export type EmailTemplateVars = Record<
  string,
  string | number | bigint | null | undefined
>

type StoreSmtp = {
  id: number
  smtp_server: string
  port: number
  sender_email: string
  login: string
  password: string
  show_tls: number
}

function applyTemplate(template: string, vars: EmailTemplateVars): string {
  return String(template || '').replace(/\{([A-Za-z0-9_.]+)\}/g, (_m, key: string) => {
    const value = vars[key]
    if (value == null) return ''
    return String(value)
  })
}

function splitRecipients(raw: string): string[] {
  return String(raw || '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && IsValidEmail(p))
}

async function loadStoreSmtp(storeId: number): Promise<StoreSmtp | null> {
  const row = await prisma.email_settings.findFirst({
    where: { store_id: storeId, status: 1 },
    orderBy: { id: 'asc' },
  })
  if (!row) return null

  const safeHost = await assertSafeHostname(row.smtp_server)
  if (!safeHost.ok) {
    console.warn('[email-rules] unsafe smtp host for store', storeId, safeHost.message)
    return null
  }
  if (!isAllowedSmtpPort(row.port)) {
    console.warn('[email-rules] disallowed smtp port for store', storeId, row.port)
    return null
  }
  return row
}

async function sendWithStoreSmtp(
  smtp: StoreSmtp,
  to: string,
  subject: string,
  text: string,
  html?: string
): Promise<boolean> {
  const passwordUpgrade = decryptAndUpgrade(smtp.password)
  if (passwordUpgrade.upgraded) {
    await prisma.email_settings.update({
      where: { id: smtp.id },
      data: { password: passwordUpgrade.upgraded },
    })
  }

  return sendSmtpMail({
    host: smtp.smtp_server,
    port: smtp.port,
    secure: smtp.show_tls === 1,
    user: smtp.login,
    pass: passwordUpgrade.plaintext,
    from: smtp.sender_email,
    to,
    subject,
    text,
    html,
    fromName: 'CryptoPayServer',
  })
}

/** Send one message using the store SMTP profile (no email rules). Soft-fails. */
export async function sendStoreSmtpEmail(params: {
  storeId: number
  to: string
  subject: string
  text: string
  html?: string
}): Promise<boolean> {
  const to = String(params.to || '').trim()
  if (!params.storeId || !to || !IsValidEmail(to)) return false
  try {
    const smtp = await loadStoreSmtp(params.storeId)
    if (!smtp) return false
    return await sendWithStoreSmtp(smtp, to, params.subject, params.text, params.html)
  } catch (e) {
    console.error('[email-rules] sendStoreSmtpEmail failed:', e)
    return false
  }
}

/**
 * Deliver all active email rules for a store trigger.
 * Soft-skips when SMTP / rules are missing; never throws to callers.
 */
export async function deliverEmailRules(params: {
  storeId: number
  trigger: EmailRuleTriggerId | number
  vars?: EmailTemplateVars
  buyerEmail?: string | null
}): Promise<{ sent: number; rules: number }> {
  const storeId = Number(params.storeId)
  const trigger = Number(params.trigger)
  if (!storeId || !trigger) return { sent: 0, rules: 0 }

  try {
    const rules = await prisma.email_rule_settings.findMany({
      where: { store_id: storeId, trigger, status: 1 },
      orderBy: { id: 'asc' },
    })
    if (rules.length === 0) return { sent: 0, rules: 0 }

    const smtp = await loadStoreSmtp(storeId)
    if (!smtp) {
      console.warn('[email-rules] skipped: store SMTP not configured', { storeId, trigger })
      return { sent: 0, rules: rules.length }
    }

    const vars = params.vars || {}
    const buyer = String(params.buyerEmail || '').trim()
    let sent = 0

    for (const rule of rules) {
      const recipients = new Set(splitRecipients(rule.recipients))
      if (rule.show_send_to_buyer === 1 && buyer && IsValidEmail(buyer)) {
        recipients.add(buyer)
      }
      if (recipients.size === 0) continue

      const subject = applyTemplate(rule.subject, vars) || 'CryptoPayServer notification'
      const text = applyTemplate(rule.body, vars)
      const html = text.includes('<') ? text : undefined

      for (const to of recipients) {
        const ok = await sendWithStoreSmtp(smtp, to, subject, text, html)
        if (ok) sent += 1
      }
    }

    return { sent, rules: rules.length }
  } catch (e) {
    console.error('[email-rules] deliverEmailRules failed:', e)
    return { sent: 0, rules: 0 }
  }
}

/** Common invoice template vars for email rules. */
export function invoiceEmailVars(invoice: {
  order_id?: number | bigint | null
  amount?: number | string | null
  crypto?: string | null
  crypto_amount?: number | string | null
  currency?: string | null
  order_status?: string | null
  buyer_email?: string | null
  notification_email?: string | null
  destination_address?: string | null
  store_id?: number | null
  network?: number | null
  escrow_status?: string | null
}): EmailTemplateVars {
  const orderId = invoice.order_id != null ? String(invoice.order_id) : ''
  return {
    OrderId: orderId,
    InvoiceId: orderId,
    Amount: invoice.amount ?? '',
    Crypto: invoice.crypto ?? '',
    CryptoAmount: invoice.crypto_amount ?? '',
    Currency: invoice.currency ?? '',
    Status: invoice.order_status ?? '',
    BuyerEmail: invoice.buyer_email || invoice.notification_email || '',
    Address: invoice.destination_address ?? '',
    StoreId: invoice.store_id ?? '',
    Network: invoice.network ?? '',
    EscrowStatus: invoice.escrow_status ?? '',
    InvoiceUrl: orderId ? `/payments/invoices/${orderId}` : '',
  }
}

export { EMAIL_RULE_TRIGGER }
