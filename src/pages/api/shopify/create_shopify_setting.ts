import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import {
  assertStoreOwnedByUser,
  forbidden,
  rateLimit,
  requireAccountPassword,
  requireAuthUserId,
} from '@/lib/auth'
import { encryptSecret } from '@/lib/crypto/secrets'
import { normalizeShopName } from '@/lib/shopify/admin'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const userId = await requireAuthUserId(req, res, req.body.user_id)
    if (!userId) return

    if (!(await rateLimit(req, res, { scope: 'shopify-create', limit: 20, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    if (
      !(await requireAccountPassword(
        req,
        res,
        userId,
        req.body.account_password || req.body.password,
        'Account password required to save Shopify credentials'
      ))
    ) {
      return
    }

    const storeId = Number(req.body.store_id)
    if (!storeId) {
      return res.status(200).json({ message: 'Invalid storeId', result: false, data: null })
    }
    if (!(await assertStoreOwnedByUser(storeId, userId))) {
      return forbidden(res)
    }

    const shopName = normalizeShopName(String(req.body.shop_name || ''))
    if (!shopName) {
      return res.status(200).json({ message: 'Invalid shop name', result: false, data: null })
    }

    const apiKey = String(req.body.api_key || '')
    const apiSecret = String(req.body.api_secret || '')
    const adminApiAccessToken = String(req.body.admin_api_access_token || '')
    if (!adminApiAccessToken) {
      return res
        .status(200)
        .json({ message: 'Admin API access token is required', result: false, data: null })
    }
    if (!apiSecret && !apiKey) {
      return res.status(200).json({
        message: 'API secret key is required for webhook verification',
        result: false,
        data: null,
      })
    }

    const existing = await prisma.shopify_settings.findFirst({
      where: { store_id: storeId, user_id: userId, status: 1 },
      select: { id: true },
    })
    if (existing) {
      return res.status(200).json({
        message: 'Shopify setting already exists — update instead',
        result: false,
        data: null,
      })
    }

    const shopify_setting = await prisma.shopify_settings.create({
      data: {
        user_id: userId,
        store_id: storeId,
        shop_name: shopName,
        api_key: encryptSecret(apiKey),
        api_secret: encryptSecret(apiSecret || apiKey),
        admin_api_access_token: encryptSecret(adminApiAccessToken),
        webhook_secret: encryptSecret(String(req.body.webhook_secret || '')),
        enabled: Number(req.body.enabled) === 2 ? 2 : 1,
        default_chain_id: req.body.default_chain_id ? Number(req.body.default_chain_id) : null,
        default_network: Number(req.body.default_network) === 2 ? 2 : 1,
        default_crypto: req.body.default_crypto ? String(req.body.default_crypto) : null,
        api_version: String(req.body.api_version || '2024-10'),
        status: 1,
      },
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: { id: shopify_setting.id },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
