import { createHmac, timingSafeEqual, randomBytes } from 'crypto'
import { decryptSecret } from '@/lib/crypto/secrets'

export type ShopifySettingCreds = {
  shop_name: string
  api_key?: string | null
  api_secret?: string | null
  admin_api_access_token: string
  webhook_secret?: string | null
  api_version?: string | null
}

export function normalizeShopName(input: string): string {
  let name = String(input || '')
    .trim()
    .toLowerCase()
  name = name.replace(/^https?:\/\//, '')
  name = name.replace(/\/$/, '')
  name = name.replace(/\.myshopify\.com$/i, '')
  name = name.split('/')[0]
  return name
}

export function shopDomain(shopName: string): string {
  const name = normalizeShopName(shopName)
  return `${name}.myshopify.com`
}

export function shopAdminBase(shopName: string, apiVersion = '2024-10'): string {
  return `https://${shopDomain(shopName)}/admin/api/${apiVersion}`
}

export function unwrapShopifySecrets(row: ShopifySettingCreds) {
  return {
    shopName: normalizeShopName(row.shop_name),
    apiKey: row.api_key ? decryptSecret(row.api_key) : '',
    apiSecret: row.api_secret ? decryptSecret(row.api_secret) : '',
    adminToken: decryptSecret(row.admin_api_access_token),
    webhookSecret: row.webhook_secret ? decryptSecret(row.webhook_secret) : '',
    apiVersion: row.api_version || '2024-10',
  }
}

/** HMAC secret: explicit webhook_secret → api_secret → legacy api_key. */
export function resolveShopifyHmacSecret(creds: ReturnType<typeof unwrapShopifySecrets>): string {
  return creds.webhookSecret || creds.apiSecret || creds.apiKey || ''
}

export function verifyShopifyWebhookHmac(
  rawBody: Buffer | string,
  hmacHeader: string | undefined,
  secret: string
): boolean {
  if (!secret || !hmacHeader) return false
  const digest = createHmac('sha256', secret)
    .update(typeof rawBody === 'string' ? rawBody : rawBody)
    .digest('base64')
  try {
    const a = Buffer.from(digest)
    const b = Buffer.from(String(hmacHeader))
    if (a.length !== b.length) return false
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}

export function generateWebhookSecret(): string {
  return randomBytes(24).toString('hex')
}

async function adminFetch(
  shopName: string,
  adminToken: string,
  apiVersion: string,
  path: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: any; message?: string }> {
  const url = `${shopAdminBase(shopName, apiVersion)}${path}`
  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': adminToken,
        ...(init?.headers || {}),
      },
    })
    const text = await response.text()
    let data: any = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = { raw: text }
    }
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        data,
        message: data?.errors || data?.error || response.statusText || 'Shopify API error',
      }
    }
    return { ok: true, status: response.status, data }
  } catch (e: any) {
    return { ok: false, status: 0, data: null, message: e?.message || 'Shopify request failed' }
  }
}

export async function testShopifyConnection(row: ShopifySettingCreds): Promise<{
  ok: boolean
  message: string
  shop?: any
}> {
  const creds = unwrapShopifySecrets(row)
  if (!creds.shopName || !creds.adminToken) {
    return { ok: false, message: 'Shop name and Admin API access token are required' }
  }
  const result = await adminFetch(
    creds.shopName,
    creds.adminToken,
    creds.apiVersion,
    '/shop.json',
    { method: 'GET' }
  )
  if (!result.ok) {
    return {
      ok: false,
      message: typeof result.message === 'string' ? result.message : 'Connection failed',
    }
  }
  return { ok: true, message: 'Connected', shop: result.data?.shop }
}

export async function appendOrderPaymentNote(params: {
  row: ShopifySettingCreds
  orderId: string | number
  checkoutUrl: string
  existingNote?: string
}): Promise<boolean> {
  const creds = unwrapShopifySecrets(params.row)
  const marker = 'CryptoPay checkout:'
  const line = `${marker} ${params.checkoutUrl}`
  const note = params.existingNote?.includes(marker)
    ? String(params.existingNote)
    : [params.existingNote, line].filter(Boolean).join('\n')

  const result = await adminFetch(
    creds.shopName,
    creds.adminToken,
    creds.apiVersion,
    `/orders/${params.orderId}.json`,
    {
      method: 'PUT',
      body: JSON.stringify({
        order: {
          id: params.orderId,
          note,
          tags: 'cryptopay-pending',
        },
      }),
    }
  )
  return result.ok
}

export async function markShopifyOrderPaid(params: {
  row: ShopifySettingCreds
  orderId: string | number
  amount: number | string
  currency: string
}): Promise<{ ok: boolean; message?: string }> {
  const creds = unwrapShopifySecrets(params.row)
  const result = await adminFetch(
    creds.shopName,
    creds.adminToken,
    creds.apiVersion,
    `/orders/${params.orderId}/transactions.json`,
    {
      method: 'POST',
      body: JSON.stringify({
        transaction: {
          kind: 'sale',
          status: 'success',
          amount: String(params.amount),
          currency: String(params.currency).toUpperCase(),
          gateway: 'CryptoPay Server',
          source: 'external',
        },
      }),
    }
  )
  if (!result.ok) {
    return {
      ok: false,
      message: typeof result.message === 'string' ? result.message : 'Failed to mark order paid',
    }
  }

  await adminFetch(
    creds.shopName,
    creds.adminToken,
    creds.apiVersion,
    `/orders/${params.orderId}.json`,
    {
      method: 'PUT',
      body: JSON.stringify({
        order: {
          id: params.orderId,
          tags: 'cryptopay-paid',
        },
      }),
    }
  )

  return { ok: true }
}

export async function registerShopifyOrderWebhook(params: {
  row: ShopifySettingCreds
  callbackUrl: string
}): Promise<{ ok: boolean; message: string; webhookId?: string }> {
  const creds = unwrapShopifySecrets(params.row)
  if (!creds.adminToken) {
    return { ok: false, message: 'Admin API access token required' }
  }

  // Avoid duplicate webhooks for the same address.
  const existing = await adminFetch(
    creds.shopName,
    creds.adminToken,
    creds.apiVersion,
    '/webhooks.json',
    { method: 'GET' }
  )
  const list = Array.isArray(existing.data?.webhooks) ? existing.data.webhooks : []
  const found = list.find(
    (w: any) =>
      String(w.address) === params.callbackUrl && String(w.topic) === 'orders/create'
  )
  if (found) {
    return { ok: true, message: 'Webhook already registered', webhookId: String(found.id) }
  }

  const created = await adminFetch(
    creds.shopName,
    creds.adminToken,
    creds.apiVersion,
    '/webhooks.json',
    {
      method: 'POST',
      body: JSON.stringify({
        webhook: {
          topic: 'orders/create',
          address: params.callbackUrl,
          format: 'json',
        },
      }),
    }
  )
  if (!created.ok) {
    return {
      ok: false,
      message:
        typeof created.message === 'string'
          ? created.message
          : 'Failed to register Shopify webhook',
    }
  }
  return {
    ok: true,
    message: 'Webhook registered',
    webhookId: created.data?.webhook?.id ? String(created.data.webhook.id) : undefined,
  }
}
