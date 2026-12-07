import { sendSmtpMail } from '@/lib/email/smtp'

export class EMAIL {
  /**
   * Per-invoice notification_email helper (settlement / status ping).
   * Uses the store SMTP profile; soft-fails when SMTP is missing.
   */
  static async sendInvoiceEmail(
    email: string,
    body: Record<string, unknown> | string,
    opts?: { storeId?: number; subject?: string }
  ): Promise<boolean> {
    try {
      const to = String(email || '').trim()
      const storeId = Number(opts?.storeId || 0)
      if (!to || !storeId) return false

      const orderId =
        typeof body === 'object' && body
          ? String((body as any).orderId ?? (body as any).order_id ?? '')
          : ''
      const status =
        typeof body === 'object' && body
          ? String((body as any).orderStatus ?? (body as any).order_status ?? 'updated')
          : 'updated'

      const subject =
        opts?.subject ||
        (orderId ? `Invoice #${orderId} ${status}` : 'CryptoPayServer invoice update')

      const text =
        typeof body === 'string'
          ? body
          : [
              orderId ? `Invoice #${orderId}` : 'Invoice update',
              `Status: ${status}`,
              '',
              JSON.stringify(body, null, 2),
            ].join('\n')

      const { sendStoreSmtpEmail } = await import('@/lib/email/deliver-rules')
      return await sendStoreSmtpEmail({
        storeId,
        to,
        subject,
        text,
      })
    } catch (e) {
      console.error('[email] sendInvoiceEmail failed:', e)
      return false
    }
  }

  static async sendEmailCore(
    host: string,
    port: number,
    isSecure: boolean,
    user: string,
    pwd: string,
    from: string,
    to: string,
    subject: string,
    text: string,
    html?: string,
    opts?: { fromName?: string }
  ): Promise<boolean> {
    return sendSmtpMail({
      host,
      port,
      secure: isSecure,
      user,
      pass: pwd,
      from,
      to,
      subject,
      text,
      html,
      fromName: opts?.fromName,
    })
  }
}
