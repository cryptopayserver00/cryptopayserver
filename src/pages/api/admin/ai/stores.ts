import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '../..'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { currentUsagePeriod, isAiOn, loadStorePlatformUsageTotals } from '@/lib/ai'
import { getOrCreatePlatformAiSettings } from '@/lib/ai/settings'
import { loadAiBillingConfig } from '@/lib/ai/billing'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return
    if (
      !(await rateLimit(req, res, {
        scope: 'rl-admin-ai-stores',
        limit: 60,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const q = String(req.query.q || '').trim()
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = 20
    const where: any = { status: 1 }
    if (q) {
      const asId = Number(q)
      const matchedUsers = await prisma.users.findMany({
        where: {
          status: 1,
          OR: [{ email: { contains: q } }, { username: { contains: q } }],
        },
        select: { id: true },
        take: 50,
      })
      where.OR = [
        ...(Number.isFinite(asId) && asId > 0 ? [{ id: asId }] : []),
        { name: { contains: q } },
        { slug: { contains: q } },
        ...(matchedUsers.length ? [{ user_id: { in: matchedUsers.map((item) => item.id) } }] : []),
      ]
    }

    const [total, stores, platform] = await Promise.all([
      prisma.stores.count({ where }),
      prisma.stores.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { id: true, name: true, slug: true, user_id: true },
      }),
      getOrCreatePlatformAiSettings(),
    ])

    const storeIds = stores.map((item) => item.id)
    const ownerIds = [...new Set(stores.map((item) => item.user_id))]
    const [settings, owners, subscriptions] = await Promise.all([
      storeIds.length
        ? prisma.store_ai_settings.findMany({
            where: { store_id: { in: storeIds }, status: 1 },
          })
        : Promise.resolve([]),
      ownerIds.length
        ? prisma.users.findMany({
            where: { id: { in: ownerIds }, status: 1 },
            select: { id: true, email: true, username: true },
          })
        : Promise.resolve([]),
      storeIds.length
        ? prisma.platform_ai_subscriptions.findMany({
            where: { store_id: { in: storeIds }, status: 1 },
          })
        : Promise.resolve([]),
    ])
    const byStore = new Map(settings.map((item) => [item.store_id, item]))
    const byOwner = new Map(owners.map((item) => [item.id, item]))
    const bySub = new Map(subscriptions.map((item) => [item.store_id, item]))
    const periodKey = currentUsagePeriod()
    const billing = await loadAiBillingConfig()

    const rows = await Promise.all(
      stores.map(async (store) => {
        const ai = byStore.get(store.id)
        const owner = byOwner.get(store.user_id)
        const sub = bySub.get(store.id)
        const subActive = Boolean(
          sub && (!sub.expires_at || sub.expires_at.getTime() > Date.now())
        )
        const usage = await loadStorePlatformUsageTotals(store.id, periodKey)
        return {
          storeId: store.id,
          name: store.name,
          slug: store.slug,
          ownerUserId: store.user_id,
          ownerEmail: owner?.email || '',
          ownerUsername: owner?.username || '',
          enabled: isAiOn(ai?.enabled),
          keyMode: ai?.key_mode || 'platform',
          platformGranted: isAiOn(ai?.platform_granted) || subActive,
          monthlyRequestLimit: ai?.monthly_request_limit || 0,
          monthlyTokenLimit: ai?.monthly_token_limit || 0,
          planCode: (subActive && sub?.plan_code) || ai?.plan_code || platform.default_plan_code,
          subscriptionSource: subActive ? sub?.source || null : null,
          subscriptionExpiresAt: subActive && sub?.expires_at ? sub.expires_at.toISOString() : null,
          usage,
        }
      })
    )

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        page,
        pageSize,
        total,
        periodKey,
        billingEnabled: billing.enabled,
        billingStoreId: billing.storeId || null,
        stores: rows,
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
