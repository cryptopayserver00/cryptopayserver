import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '../..'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'
import { createAiPlanInvoice } from '@/lib/ai/billing'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return
    if (
      !(await rateLimit(req, res, {
        scope: `admin-ai-invoice:${admin.userId}`,
        limit: 40,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const storeId = Number(req.body.store_id)
    if (!storeId) {
      return res.status(200).json({ message: 'Invalid store id', result: false, data: null })
    }
    const store = await prisma.stores.findFirst({
      where: { id: storeId, status: 1 },
      select: { id: true, user_id: true, name: true },
    })
    if (!store) {
      return res.status(200).json({ message: 'Store not found', result: false, data: null })
    }
    const owner = await prisma.users.findFirst({
      where: { id: store.user_id, status: 1 },
      select: { email: true },
    })

    const created = await createAiPlanInvoice({
      buyerUserId: store.user_id,
      buyerStoreId: store.id,
      buyerEmail: owner?.email,
      planCode: String(req.body.plan_code || ''),
    })
    if (!created.ok) {
      return res.status(200).json({ message: created.message, result: false, data: null })
    }

    await writeOperationLog({
      storeId: store.id,
      actorUserId: admin.userId,
      actorEmail: await resolveActorEmail(admin.userId),
      action: AUDIT_ACTION.AI_PLAN_INVOICE,
      category: AUDIT_CATEGORY.SETTINGS,
      resourceType: 'platform_ai_purchases',
      resourceId: created.orderId,
      summary: `Admin issued AI ${created.plan.code} invoice`,
      metadata: {
        plan_code: created.plan.code,
        order_id: created.orderId,
        checkout_url: created.checkoutUrl,
        amount: created.amount,
        currency: created.currency,
      },
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        storeId: store.id,
        planCode: created.plan.code,
        orderId: created.orderId,
        checkoutUrl: created.checkoutUrl,
        amount: created.amount,
        currency: created.currency,
        crypto: created.crypto,
        cryptoAmount: created.cryptoAmount,
        buyerEmail: owner?.email || '',
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
