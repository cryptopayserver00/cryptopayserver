import { prisma } from '@/lib/prisma'
import { WEBHOOK } from '@/utils/webhook'
import { buildInvoiceWebhookData, type InvoiceWebhookSource } from '@/lib/invoice/webhook-payload'

/** Deliver store webhooks + optional per-invoice notification_url for an escrow/invoice event. */
export async function deliverInvoiceEventWebhooks(
  invoice: InvoiceWebhookSource & {
    store_id: number
    notification_url?: string | null
  },
  event: string,
  extras?: Record<string, unknown>
) {
  const body = {
    ...buildInvoiceWebhookData(invoice),
    ...(extras || {}),
  }

  if (invoice.notification_url && invoice.notification_url !== '') {
    try {
      await WEBHOOK.sendWebhook(invoice.notification_url, body, {
        event,
        storeId: invoice.store_id,
        persist: true,
      })
    } catch (e) {
      console.error(`${event} notification_url webhook failed`, e)
    }
  }

  try {
    const storeHooks = await prisma.webhook_settings.findMany({
      where: {
        store_id: invoice.store_id,
        status: 1,
        enabled: 1,
      },
    })
    await WEBHOOK.deliverStoreWebhooks(invoice.store_id, body, event, storeHooks)
  } catch (e) {
    console.error(`${event} store webhook delivery failed`, e)
  }
}
