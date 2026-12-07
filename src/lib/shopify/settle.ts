import { prisma } from '@/lib/prisma'
import { markShopifyOrderPaid } from '@/lib/shopify/admin'

function parseMetadata(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null
  if (typeof raw === 'object') return raw as Record<string, unknown>
  try {
    return JSON.parse(String(raw))
  } catch {
    return null
  }
}

/** After a CPS invoice settles, mark the linked Shopify order as paid. */
export async function settleShopifyOrderForInvoice(invoice: {
  order_id: bigint | number
  amount: number
  currency: string
  metadata?: string | null
  store_id: number
  user_id?: number | null
}): Promise<void> {
  try {
    const meta = parseMetadata(invoice.metadata)
    const shopifyOrderId = meta?.shopify_order_id
      ? String(meta.shopify_order_id)
      : null

    const link = await prisma.shopify_order_links.findFirst({
      where: {
        invoice_order_id: BigInt(invoice.order_id),
        status: 1,
      },
    })

    const orderId = shopifyOrderId || link?.shopify_order_id
    if (!orderId) return

    if (link && link.link_status === 2) return

    const setting = await prisma.shopify_settings.findFirst({
      where: {
        store_id: invoice.store_id,
        status: 1,
        enabled: 1,
        ...(link ? { id: link.shopify_setting_id } : {}),
      },
    })
    if (!setting) return

    const result = await markShopifyOrderPaid({
      row: setting,
      orderId,
      amount: link?.amount ?? invoice.amount,
      currency: link?.currency ?? invoice.currency,
    })

    if (result.ok && link) {
      await prisma.shopify_order_links.update({
        where: { id: link.id },
        data: { link_status: 2 },
      })
    } else if (!result.ok) {
      console.error('[shopify] mark paid failed', result.message)
    }
  } catch (e) {
    console.error('[shopify] settle hook error', e)
  }
}
