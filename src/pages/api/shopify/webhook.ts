import type { NextApiRequest, NextApiResponse } from 'next'
import { prisma } from '@/lib/prisma'
import {
  normalizeShopName,
  resolveShopifyHmacSecret,
  unwrapShopifySecrets,
  verifyShopifyWebhookHmac,
} from '@/lib/shopify/admin'
import { createShopifyOrderCheckout } from '@/lib/shopify/create-order-checkout'
import { rateLimit } from '@/lib/auth'

export const config = {
  api: {
    bodyParser: false,
  },
}

async function readRawBody(req: NextApiRequest): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ message: 'Method not allowed' })
    }

    if (!(await rateLimit(req, res, { scope: 'shopify-webhook', limit: 120, windowMs: 60 * 1000 }))) {
      return
    }

    const raw = await readRawBody(req)
    const shopDomain = String(req.headers['x-shopify-shop-domain'] || '')
    const topic = String(req.headers['x-shopify-topic'] || '')
    const hmac = String(req.headers['x-shopify-hmac-sha256'] || '')

    if (!shopDomain) {
      return res.status(400).json({ message: 'Missing shop domain' })
    }

    const shopName = normalizeShopName(shopDomain)
    const setting = await prisma.shopify_settings.findFirst({
      where: {
        status: 1,
        enabled: 1,
        shop_name: shopName,
      },
    })
    if (!setting) {
      return res.status(404).json({ message: 'Unknown shop' })
    }

    const creds = unwrapShopifySecrets(setting)
    const secret = resolveShopifyHmacSecret(creds)
    if (!verifyShopifyWebhookHmac(raw, hmac, secret)) {
      return res.status(401).json({ message: 'Invalid HMAC' })
    }

    if (topic !== 'orders/create' && topic !== 'orders/updated') {
      return res.status(200).json({ message: 'ignored', topic })
    }

    let order: any
    try {
      order = JSON.parse(raw.toString('utf8'))
    } catch {
      return res.status(400).json({ message: 'Invalid JSON' })
    }

    const result = await createShopifyOrderCheckout({
      setting,
      order,
    })

    if (!result.ok) {
      // Acknowledge webhook even when we skip (already paid, etc.) so Shopify does not retry forever.
      return res.status(200).json({ message: result.message, result: false })
    }

    return res.status(200).json({
      message: '',
      result: true,
      checkoutUrl: result.checkoutUrl,
      orderId: String(result.orderId),
      reused: result.reused,
    })
  } catch (e) {
    console.error('[shopify webhook]', e)
    return res.status(500).json({ message: 'Internal server error' })
  }
}
