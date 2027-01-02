import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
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

    const access = await requireStorePermission(
      req,
      res,
      req.body.store_id,
      STORE_PERMISSION.ModifyStores,
      req.body.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: `billing-buy-ai:${access.actorUserId}`,
        limit: 20,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const user = await prisma.users.findFirst({
      where: { id: access.actorUserId, status: 1 },
      select: { email: true },
    })
    const created = await createAiPlanInvoice({
      buyerUserId: access.ownerUserId,
      buyerStoreId: access.storeId,
      buyerEmail: user?.email,
      planCode: String(req.body.plan_code || ''),
    })
    if (!created.ok) {
      return res.status(200).json({ message: created.message, result: false, data: null })
    }

    await writeOperationLog({
      storeId: access.storeId,
      actorUserId: access.actorUserId,
      actorEmail: await resolveActorEmail(access.actorUserId),
      action: AUDIT_ACTION.AI_PLAN_INVOICE,
      category: AUDIT_CATEGORY.SETTINGS,
      resourceType: 'platform_ai_purchases',
      resourceId: created.orderId,
      summary: `AI ${created.plan.code} invoice issued`,
      metadata: {
        plan_code: created.plan.code,
        order_id: created.orderId,
        amount: created.amount,
        currency: created.currency,
      },
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        planCode: created.plan.code,
        orderId: created.orderId,
        checkoutUrl: created.checkoutUrl,
        amount: created.amount,
        currency: created.currency,
        crypto: created.crypto,
        cryptoAmount: created.cryptoAmount,
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
