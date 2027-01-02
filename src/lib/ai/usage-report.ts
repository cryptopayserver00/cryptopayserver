import { prisma } from '@/lib/prisma'
import { currentUsagePeriod } from './constants'

export type UsageRange = '7d' | '28d' | 'month'
export type UsageSourceFilter = 'all' | 'platform' | 'byok'

export type UsageTotalsReport = {
  requests: number
  successRequests: number
  errorRequests: number
  deniedRequests: number
  promptTokens: number
  completionTokens: number
  totalTokens: number
  successRate: number | null
}

export type UsageDayPoint = {
  date: string
  requests: number
  successRequests: number
  errorRequests: number
  totalTokens: number
}

export type UsageBreakdownRow = {
  key: string
  requests: number
  totalTokens: number
}

export type UsageEventRow = {
  id: number
  storeId: number
  storeName?: string
  source: string
  requestKind: string
  model: string
  planCode: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  outcome: string
  errorCode: string | null
  createdAt: string
}

export type UsageReport = {
  range: UsageRange
  source: UsageSourceFilter
  periodKey: string
  from: string
  to: string
  totals: UsageTotalsReport
  days: UsageDayPoint[]
  byKind: UsageBreakdownRow[]
  byOutcome: UsageBreakdownRow[]
  bySource: UsageBreakdownRow[]
  topStores: Array<UsageBreakdownRow & { storeId: number; storeName: string }>
  recent: UsageEventRow[]
}

const DAY_MS = 24 * 60 * 60 * 1000

export function normalizeUsageRange(value: unknown): UsageRange {
  const raw = String(value || '').trim()
  if (raw === '7d' || raw === '28d' || raw === 'month') return raw
  return '28d'
}

export function normalizeUsageSource(value: unknown): UsageSourceFilter {
  const raw = String(value || '').trim()
  if (raw === 'platform' || raw === 'byok') return raw
  return 'all'
}

export function resolveUsageWindow(range: UsageRange, now = new Date()) {
  const to = now
  if (range === 'month') {
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0))
    return { from, to, range }
  }
  const days = range === '7d' ? 7 : 28
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  from.setTime(from.getTime() - (days - 1) * DAY_MS)
  return { from, to, range }
}

function utcDateKey(value: Date): string {
  return value.toISOString().slice(0, 10)
}

function emptyTotals(): UsageTotalsReport {
  return {
    requests: 0,
    successRequests: 0,
    errorRequests: 0,
    deniedRequests: 0,
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    successRate: null,
  }
}

function bumpBreakdown(map: Map<string, UsageBreakdownRow>, key: string, tokens: number) {
  const current = map.get(key) || { key, requests: 0, totalTokens: 0 }
  current.requests += 1
  current.totalTokens += tokens
  map.set(key, current)
}

export async function loadAiUsageReport(params: {
  storeId?: number
  range?: unknown
  source?: unknown
  includeStoreNames?: boolean
}): Promise<UsageReport> {
  const range = normalizeUsageRange(params.range)
  const source = normalizeUsageSource(params.source)
  const { from, to } = resolveUsageWindow(range)
  const events = await prisma.ai_usage_events.findMany({
    where: {
      created_at: { gte: from, lte: to },
      ...(params.storeId ? { store_id: params.storeId } : {}),
      ...(source === 'all' ? {} : { source }),
    },
    orderBy: { created_at: 'desc' },
    select: {
      id: true,
      store_id: true,
      source: true,
      request_kind: true,
      model: true,
      plan_code: true,
      prompt_tokens: true,
      completion_tokens: true,
      total_tokens: true,
      outcome: true,
      error_code: true,
      created_at: true,
    },
  })

  const totals = emptyTotals()
  const dayMap = new Map<string, UsageDayPoint>()
  const kindMap = new Map<string, UsageBreakdownRow>()
  const outcomeMap = new Map<string, UsageBreakdownRow>()
  const sourceMap = new Map<string, UsageBreakdownRow>()
  const storeMap = new Map<number, { requests: number; totalTokens: number }>()

  const cursor = new Date(from)
  while (cursor.getTime() <= to.getTime()) {
    const key = utcDateKey(cursor)
    dayMap.set(key, {
      date: key,
      requests: 0,
      successRequests: 0,
      errorRequests: 0,
      totalTokens: 0,
    })
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }

  for (const event of events) {
    totals.requests += 1
    totals.promptTokens += event.prompt_tokens || 0
    totals.completionTokens += event.completion_tokens || 0
    totals.totalTokens += event.total_tokens || 0
    if (event.outcome === 'success') totals.successRequests += 1
    else if (event.outcome === 'denied') totals.deniedRequests += 1
    else totals.errorRequests += 1

    const day = dayMap.get(utcDateKey(event.created_at))
    if (day) {
      day.requests += 1
      day.totalTokens += event.total_tokens || 0
      if (event.outcome === 'success') day.successRequests += 1
      else day.errorRequests += 1
    }

    bumpBreakdown(kindMap, event.request_kind || 'unknown', event.total_tokens || 0)
    bumpBreakdown(outcomeMap, event.outcome || 'unknown', event.total_tokens || 0)
    bumpBreakdown(sourceMap, event.source || 'unknown', event.total_tokens || 0)

    const store = storeMap.get(event.store_id) || { requests: 0, totalTokens: 0 }
    store.requests += 1
    store.totalTokens += event.total_tokens || 0
    storeMap.set(event.store_id, store)
  }

  totals.successRate =
    totals.requests > 0 ? Math.round((totals.successRequests / totals.requests) * 1000) / 10 : null

  const topStoreIds = [...storeMap.entries()]
    .sort((a, b) => b[1].requests - a[1].requests)
    .slice(0, 8)
    .map(([storeId]) => storeId)

  const storeNames = new Map<number, string>()
  if (params.includeStoreNames && topStoreIds.length) {
    const stores = await prisma.stores.findMany({
      where: { id: { in: [...new Set([...topStoreIds, ...events.slice(0, 20).map((item) => item.store_id)])] } },
      select: { id: true, name: true },
    })
    for (const store of stores) storeNames.set(store.id, store.name)
  }

  return {
    range,
    source,
    periodKey: currentUsagePeriod(),
    from: from.toISOString(),
    to: to.toISOString(),
    totals,
    days: [...dayMap.values()],
    byKind: [...kindMap.values()].sort((a, b) => b.requests - a.requests),
    byOutcome: [...outcomeMap.values()].sort((a, b) => b.requests - a.requests),
    bySource: [...sourceMap.values()].sort((a, b) => b.requests - a.requests),
    topStores: params.storeId
      ? []
      : topStoreIds.map((storeId) => ({
          key: String(storeId),
          storeId,
          storeName: storeNames.get(storeId) || `Store #${storeId}`,
          requests: storeMap.get(storeId)?.requests || 0,
          totalTokens: storeMap.get(storeId)?.totalTokens || 0,
        })),
    recent: events.slice(0, 20).map((event) => ({
      id: event.id,
      storeId: event.store_id,
      storeName: storeNames.get(event.store_id),
      source: event.source,
      requestKind: event.request_kind,
      model: event.model,
      planCode: event.plan_code,
      promptTokens: event.prompt_tokens,
      completionTokens: event.completion_tokens,
      totalTokens: event.total_tokens,
      outcome: event.outcome,
      errorCode: event.error_code,
      createdAt: event.created_at.toISOString(),
    })),
  }
}
