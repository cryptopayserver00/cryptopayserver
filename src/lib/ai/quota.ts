import { prisma } from '@/lib/prisma'
import { currentUsagePeriod } from './constants'

export type UsageTotals = {
  requests: number
  tokens: number
}

export type QuotaLimits = {
  requestLimit: number
  tokenLimit: number
}

export type QuotaCheck = {
  ok: boolean
  reason: string
  used: UsageTotals
  limits: QuotaLimits
}

/** 0 means unlimited. */
export function resolveEffectiveLimit(storeOverride: number, platformDefault: number): number {
  const override = Number(storeOverride) || 0
  if (override > 0) return override
  return Math.max(0, Number(platformDefault) || 0)
}

export function quotaRemaining(used: number, limit: number): number | null {
  if (limit <= 0) return null
  return Math.max(0, limit - used)
}

export function evaluateQuota(used: UsageTotals, limits: QuotaLimits): QuotaCheck {
  if (limits.requestLimit > 0 && used.requests >= limits.requestLimit) {
    return {
      ok: false,
      reason: 'Monthly AI request quota reached',
      used,
      limits,
    }
  }
  if (limits.tokenLimit > 0 && used.tokens >= limits.tokenLimit) {
    return {
      ok: false,
      reason: 'Monthly AI token quota reached',
      used,
      limits,
    }
  }
  return { ok: true, reason: '', used, limits }
}

export async function loadPlatformUsageTotals(periodKey = currentUsagePeriod()): Promise<UsageTotals> {
  const agg = await prisma.ai_usage_events.aggregate({
    where: {
      period_key: periodKey,
      source: 'platform',
      outcome: 'success',
    },
    _count: { _all: true },
    _sum: { total_tokens: true },
  })
  return {
    requests: agg._count._all || 0,
    tokens: agg._sum.total_tokens || 0,
  }
}

export async function loadStorePlatformUsageTotals(
  storeId: number,
  periodKey = currentUsagePeriod()
): Promise<UsageTotals> {
  const agg = await prisma.ai_usage_events.aggregate({
    where: {
      store_id: storeId,
      period_key: periodKey,
      source: 'platform',
      outcome: 'success',
    },
    _count: { _all: true },
    _sum: { total_tokens: true },
  })
  return {
    requests: agg._count._all || 0,
    tokens: agg._sum.total_tokens || 0,
  }
}

export async function loadStoreUsageTotals(
  storeId: number,
  periodKey = currentUsagePeriod()
): Promise<{ platform: UsageTotals; byok: UsageTotals }> {
  const rows = await prisma.ai_usage_events.groupBy({
    by: ['source'],
    where: {
      store_id: storeId,
      period_key: periodKey,
      outcome: 'success',
    },
    _count: { _all: true },
    _sum: { total_tokens: true },
  })
  const empty = { requests: 0, tokens: 0 }
  const platform = { ...empty }
  const byok = { ...empty }
  for (const row of rows) {
    const target = row.source === 'byok' ? byok : platform
    target.requests = row._count._all || 0
    target.tokens = row._sum.total_tokens || 0
  }
  return { platform, byok }
}

export async function checkPlatformQuota(params: {
  storeId: number
  storeRequestLimit: number
  storeTokenLimit: number
  defaultRequestLimit: number
  defaultTokenLimit: number
  platformRequestLimit: number
  platformTokenLimit: number
  periodKey?: string
}): Promise<QuotaCheck> {
  const periodKey = params.periodKey || currentUsagePeriod()
  const storeLimits: QuotaLimits = {
    requestLimit: resolveEffectiveLimit(params.storeRequestLimit, params.defaultRequestLimit),
    tokenLimit: resolveEffectiveLimit(params.storeTokenLimit, params.defaultTokenLimit),
  }
  const storeUsed = await loadStorePlatformUsageTotals(params.storeId, periodKey)
  const storeCheck = evaluateQuota(storeUsed, storeLimits)
  if (!storeCheck.ok) return storeCheck

  const platformLimits: QuotaLimits = {
    requestLimit: Math.max(0, Number(params.platformRequestLimit) || 0),
    tokenLimit: Math.max(0, Number(params.platformTokenLimit) || 0),
  }
  if (platformLimits.requestLimit <= 0 && platformLimits.tokenLimit <= 0) {
    return storeCheck
  }
  const platformUsed = await loadPlatformUsageTotals(periodKey)
  const platformCheck = evaluateQuota(platformUsed, platformLimits)
  if (!platformCheck.ok) {
    return {
      ...platformCheck,
      reason:
        platformCheck.reason === 'Monthly AI request quota reached'
          ? 'Platform monthly AI request quota reached'
          : 'Platform monthly AI token quota reached',
    }
  }
  return storeCheck
}
