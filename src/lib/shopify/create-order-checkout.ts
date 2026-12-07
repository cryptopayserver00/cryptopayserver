import { prisma } from '@/lib/prisma'
import {
  createStoreInvoice,
  resolveDefaultPaymentMethod,
} from '@/lib/invoice/create-store-invoice'
import { appendOrderPaymentNote, normalizeShopName } from '@/lib/shopify/admin'
import { INVOICE_SOURCE_TYPE } from '@/packages/constants'
import { signPublicResource } from '@/lib/security/public-token'
import { SITE_URL } from '@/packages/constants/general'

function appBaseUrl(): string {
  return (
    SITE_URL ||
    String(process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || '')
      .trim()
      .replace(/\/$/, '')
  )
}

export type ShopifyOrderPayload = {
  id: number | string
  name?: string
  email?: string
  currency?: string
  total_price?: string | number
  financial_status?: string
  note?: string
  gateway?: string
  payment_gateway_names?: string[]
}

/**
 * Create (or reuse) a CPS invoice checkout link for a Shopify order.
 */
export async function createShopifyOrderCheckout(params: {
  setting: {
    id: number
    user_id: number
    store_id: number
    shop_name: string
    api_key: string
    api_secret: string
    admin_api_access_token: string
    webhook_secret: string
    api_version: string
    default_chain_id: number | null
    default_network: number
    default_crypto: string | null
    enabled: number
  }
  order: ShopifyOrderPayload
}): Promise<{ ok: true; checkoutUrl: string; orderId: bigint; reused: boolean } | { ok: false; message: string }> {
  const { setting, order } = params
  if (Number(setting.enabled) !== 1) {
    return { ok: false, message: 'Shopify integration is disabled' }
  }

  const shopifyOrderId = String(order.id)
  const existing = await prisma.shopify_order_links.findFirst({
    where: {
      store_id: setting.store_id,
      shopify_order_id: shopifyOrderId,
      status: 1,
    },
  })
  if (existing) {
    return {
      ok: true,
      checkoutUrl: existing.checkout_url,
      orderId: existing.invoice_order_id,
      reused: true,
    }
  }

  const financial = String(order.financial_status || '').toLowerCase()
  if (financial === 'paid' || financial === 'refunded' || financial === 'voided') {
    return { ok: false, message: `Order already ${financial}` }
  }

  const amount = Number(order.total_price)
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, message: 'Invalid order amount' }
  }

  const currency = String(order.currency || 'USD').toUpperCase()
  const network = Number(setting.default_network) === 2 ? 2 : 1
  const method = await resolveDefaultPaymentMethod({
    userId: setting.user_id,
    storeId: setting.store_id,
    network,
    preferredChainId: setting.default_chain_id,
    preferredCrypto: setting.default_crypto,
  })
  if (!method) {
    return {
      ok: false,
      message:
        'No payment method configured. Set a default chain/crypto on the Shopify plugin page and ensure a wallet address is active.',
    }
  }

  const created = await createStoreInvoice({
    userId: setting.user_id,
    storeId: setting.store_id,
    chainId: method.chainId,
    network,
    amount,
    currency,
    crypto: method.crypto,
    description: `Shopify order ${order.name || shopifyOrderId}`,
    buyerEmail: order.email || undefined,
    metadata: {
      source: 'shopify',
      shopify_order_id: shopifyOrderId,
      shopify_order_name: order.name || null,
      shop_name: normalizeShopName(setting.shop_name),
    },
    sourceType: INVOICE_SOURCE_TYPE.Invoice,
  })
  if (!created.ok) return created

  const link = await prisma.shopify_order_links.create({
    data: {
      user_id: setting.user_id,
      store_id: setting.store_id,
      shopify_setting_id: setting.id,
      shop_name: normalizeShopName(setting.shop_name),
      shopify_order_id: shopifyOrderId,
      shopify_order_name: order.name || null,
      invoice_order_id: created.orderId,
      amount,
      currency,
      checkout_url: created.checkoutUrl,
      link_status: 1,
      status: 1,
    },
  })

  // Best-effort: write checkout URL onto the Shopify order note.
  await appendOrderPaymentNote({
    row: setting,
    orderId: shopifyOrderId,
    checkoutUrl: created.checkoutUrl,
    existingNote: order.note,
  })

  // Ensure checkout URL uses absolute base when available.
  if (!created.checkoutUrl.startsWith('http') && appBaseUrl()) {
    const accessToken = signPublicResource('invoice', created.orderId)
    const absolute = `${appBaseUrl()}/invoices/${created.orderId}?t=${encodeURIComponent(accessToken)}`
    await prisma.shopify_order_links.update({
      where: { id: link.id },
      data: { checkout_url: absolute },
    })
    return { ok: true, checkoutUrl: absolute, orderId: created.orderId, reused: false }
  }

  return { ok: true, checkoutUrl: created.checkoutUrl, orderId: created.orderId, reused: false }
}
