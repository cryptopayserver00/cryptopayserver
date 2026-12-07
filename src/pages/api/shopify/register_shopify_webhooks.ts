import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireAuth, forbidden, requireAccountPassword } from '@/lib/auth'
import { registerShopifyOrderWebhook } from '@/lib/shopify/admin'
import { SITE_URL } from '@/packages/constants/general'

function webhookCallbackUrl(): string {
  const base = (
    SITE_URL ||
    String(process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || '')
      .trim()
      .replace(/\/$/, '')
  )
  if (!base) return ''
  return `${base}/api/shopify/webhook`
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const session = await requireAuth(req, res)
    if (!session) return

    if (
      !(await rateLimit(req, res, { scope: 'shopify-register-wh', limit: 10, windowMs: 15 * 60 * 1000 }))
    ) {
      return
    }

    const id = Number(req.body.id)
    if (!id) {
      return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    }

    if (
      !(await requireAccountPassword(
        req,
        res,
        session.userId,
        req.body.account_password || req.body.password,
        'Account password required to register Shopify webhooks'
      ))
    ) {
      return
    }

    const setting = await prisma.shopify_settings.findFirst({
      where: { id, user_id: session.userId, status: 1 },
    })
    if (!setting) return forbidden(res)

    const callbackUrl = webhookCallbackUrl()
    if (!callbackUrl || !callbackUrl.startsWith('https://')) {
      return res.status(200).json({
        message:
          'APP_BASE_URL / NEXT_PUBLIC_APP_URL must be a public HTTPS origin to register Shopify webhooks',
        result: false,
        data: null,
      })
    }

    const result = await registerShopifyOrderWebhook({ row: setting, callbackUrl })
    return res.status(200).json({
      message: result.message,
      result: result.ok,
      data: result.ok ? { webhookId: result.webhookId, callbackUrl } : null,
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
