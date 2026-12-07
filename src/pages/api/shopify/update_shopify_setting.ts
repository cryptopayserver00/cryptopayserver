import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { forbidden, rateLimit, requireAccountPassword, requireAuth } from '@/lib/auth'
import { encryptSecret } from '@/lib/crypto/secrets'
import { normalizeShopName } from '@/lib/shopify/admin'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.PUT) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const session = await requireAuth(req, res)
    if (!session) return

    if (!(await rateLimit(req, res, { scope: 'shopify-update', limit: 30, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const id = Number(req.body.id)
    if (!id) {
      return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    }
    const owned = await prisma.shopify_settings.findFirst({
      where: { id: Number(id), user_id: session.userId, status: 1 },
      select: { id: true },
    })
    if (!owned) {
      return forbidden(res)
    }

    const updateData: { [key: string]: any } = {}

    if (req.body.shop_name) updateData.shop_name = normalizeShopName(String(req.body.shop_name))

    const apiKey = String(req.body.api_key || '')
    if (apiKey && !apiKey.startsWith('•')) {
      updateData.api_key = encryptSecret(apiKey)
    }

    const apiSecret = String(req.body.api_secret || '')
    if (apiSecret && !apiSecret.startsWith('•')) {
      updateData.api_secret = encryptSecret(apiSecret)
    }

    const adminToken = String(req.body.admin_api_access_token || '')
    if (adminToken && !adminToken.startsWith('•')) {
      updateData.admin_api_access_token = encryptSecret(adminToken)
    }

    const webhookSecret = String(req.body.webhook_secret || '')
    if (webhookSecret && !webhookSecret.startsWith('•')) {
      updateData.webhook_secret = encryptSecret(webhookSecret)
    }

    if (req.body.enabled != null) {
      updateData.enabled = Number(req.body.enabled) === 2 ? 2 : 1
    }
    if (req.body.default_chain_id !== undefined) {
      updateData.default_chain_id = req.body.default_chain_id
        ? Number(req.body.default_chain_id)
        : null
    }
    if (req.body.default_network != null) {
      updateData.default_network = Number(req.body.default_network) === 2 ? 2 : 1
    }
    if (req.body.default_crypto !== undefined) {
      updateData.default_crypto = req.body.default_crypto
        ? String(req.body.default_crypto)
        : null
    }
    if (req.body.api_version) {
      updateData.api_version = String(req.body.api_version)
    }

    if (
      updateData.api_key ||
      updateData.api_secret ||
      updateData.admin_api_access_token ||
      updateData.webhook_secret
    ) {
      if (
        !(await requireAccountPassword(
          req,
          res,
          session.userId,
          req.body.account_password || req.body.password,
          'Account password required to update Shopify credentials'
        ))
      ) {
        return
      }
    }

    await prisma.shopify_settings.update({
      data: updateData,
      where: {
        id: owned.id,
        user_id: session.userId,
        status: 1,
      },
    })

    return res.status(200).json({ message: '', result: true, data: null })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
