import { describe, expect, it } from 'vitest'
import {
  normalizeShopName,
  shopDomain,
  verifyShopifyWebhookHmac,
} from '@/lib/shopify/admin'
import { createHmac } from 'crypto'

describe('shopify helpers', () => {
  it('normalizes shop names', () => {
    expect(normalizeShopName('https://My-Shop.myshopify.com/')).toBe('my-shop')
    expect(normalizeShopName('my-shop')).toBe('my-shop')
    expect(shopDomain('My-Shop')).toBe('my-shop.myshopify.com')
  })

  it('verifies webhook HMAC', () => {
    const body = Buffer.from('{"id":1}')
    const secret = 'shpss_test_secret'
    const hmac = createHmac('sha256', secret).update(body).digest('base64')
    expect(verifyShopifyWebhookHmac(body, hmac, secret)).toBe(true)
    expect(verifyShopifyWebhookHmac(body, 'bad', secret)).toBe(false)
  })
})
