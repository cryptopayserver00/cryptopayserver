import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '../..'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'
import { AI_FLAG, isAiOn, normalizeAiFlag, normalizePlanCode, normalizeQuotaLimit } from '@/lib/ai/constants'
import { getOrCreateStoreAiSettings } from '@/lib/ai/settings'
import { getAiPaidPlan } from '@/lib/ai/plans'
import {
  activateAiSubscription,
  deactivateAiSubscription,
  isAiBillingEnabled,
} from '@/lib/ai/billing'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.PUT) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return
    if (
      !(await rateLimit(req, res, {
        scope: `admin-ai-store:${admin.userId}`,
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

    const current = await getOrCreateStoreAiSettings(store.id, store.user_id)
    const nextGranted =
      req.body.platform_granted === undefined
        ? current.platform_granted
        : normalizeAiFlag(req.body.platform_granted, current.platform_granted)
    const nextPlan =
      req.body.plan_code === undefined ? current.plan_code : normalizePlanCode(req.body.plan_code)
    const paidPlan = getAiPaidPlan(nextPlan)

    if (!isAiOn(nextGranted)) {
      await deactivateAiSubscription(store.id)
    } else if (paidPlan) {
      await activateAiSubscription({
        storeId: store.id,
        buyerUserId: store.user_id,
        plan: paidPlan,
        source: 'complimentary',
        days: null,
      })
    } else if ((await isAiBillingEnabled()) && isAiOn(nextGranted)) {
      await activateAiSubscription({
        storeId: store.id,
        buyerUserId: store.user_id,
        plan: getAiPaidPlan('starter')!,
        source: 'complimentary',
        days: null,
      })
    }

    const afterGrant = await getOrCreateStoreAiSettings(store.id, store.user_id)
    const updated = await prisma.store_ai_settings.update({
      where: { id: afterGrant.id },
      data: {
        platform_granted: isAiOn(nextGranted) ? AI_FLAG.On : AI_FLAG.Off,
        monthly_request_limit:
          req.body.monthly_request_limit === undefined
            ? afterGrant.monthly_request_limit
            : normalizeQuotaLimit(req.body.monthly_request_limit, afterGrant.monthly_request_limit),
        monthly_token_limit:
          req.body.monthly_token_limit === undefined
            ? afterGrant.monthly_token_limit
            : normalizeQuotaLimit(req.body.monthly_token_limit, afterGrant.monthly_token_limit),
        plan_code: !isAiOn(nextGranted)
          ? 'none'
          : paidPlan
            ? paidPlan.code
            : nextPlan || afterGrant.plan_code,
      },
    })

    await writeOperationLog({
      storeId: store.id,
      actorUserId: admin.userId,
      actorEmail: await resolveActorEmail(admin.userId),
      action: AUDIT_ACTION.AI_PLATFORM_GRANT,
      category: AUDIT_CATEGORY.SETTINGS,
      resourceType: 'store_ai_settings',
      resourceId: store.id,
      summary: 'Platform AI grant or quota updated',
      metadata: {
        platform_granted: updated.platform_granted,
        monthly_request_limit: updated.monthly_request_limit,
        monthly_token_limit: updated.monthly_token_limit,
        plan_code: updated.plan_code,
      },
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        storeId: store.id,
        name: store.name,
        platformGranted: isAiOn(updated.platform_granted),
        monthlyRequestLimit: updated.monthly_request_limit,
        monthlyTokenLimit: updated.monthly_token_limit,
        planCode: updated.plan_code,
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
