import {
  AI_KEY_MODE,
  currentUsagePeriod,
  isAiOn,
  normalizeAiKeyMode,
  type AiKeyMode,
} from './constants'
import {
  checkPlatformQuota,
  evaluateQuota,
  loadPlatformUsageTotals,
  loadStoreUsageTotals,
  quotaRemaining,
  resolveEffectiveLimit,
} from './quota'
import { isAiBillingEnabled, loadActiveAiSubscription, serializeAiSubscription } from './billing'
import {
  decryptPlatformApiKey,
  decryptStoreApiKey,
  getOrCreatePlatformAiSettings,
  getOrCreateStoreAiSettings,
  platformKeyConfigured,
  type PlatformAiSettingsRow,
  type ResolvedAiCredentials,
  type StoreAiSettingsRow,
} from './settings'

export type AiAccessStatus = {
  available: boolean
  reason: string
  enabled: boolean
  keyMode: AiKeyMode
  source: AiKeyMode | null
  platformGranted: boolean
  platformEnabled: boolean
  planCode: string
  billingEnabled: boolean
  subscription: {
    active: boolean
    planCode: string
    source: string | null
    expiresAt: string | null
    monthlyRequestLimit: number
    monthlyTokenLimit: number
  }
  periodKey: string
  usage: {
    platformRequests: number
    platformTokens: number
    byokRequests: number
    byokTokens: number
  }
  quota: {
    requestLimit: number
    tokenLimit: number
    requestsRemaining: number | null
    tokensRemaining: number | null
  }
}

export async function resolveAiCredentials(params: {
  store: StoreAiSettingsRow
  platform: PlatformAiSettingsRow
}): Promise<{ ok: true; credentials: ResolvedAiCredentials } | { ok: false; reason: string }> {
  if (!isAiOn(params.store.enabled)) {
    return { ok: false, reason: 'AI assistant is turned off for this store' }
  }

  const mode = normalizeAiKeyMode(params.store.key_mode)
  if (mode === AI_KEY_MODE.Byok) {
    const apiKey = decryptStoreApiKey(params.store)
    if (!apiKey) return { ok: false, reason: 'Store AI API key is not configured' }
    return {
      ok: true,
      credentials: {
        source: AI_KEY_MODE.Byok,
        provider: params.store.provider,
        baseUrl: params.store.base_url,
        apiKey,
        model: params.store.model,
        planCode: params.store.plan_code,
      },
    }
  }

  if (!isAiOn(params.platform.enabled)) {
    return { ok: false, reason: 'Platform AI is not enabled' }
  }
  const billingOn = await isAiBillingEnabled()
  const subscription = billingOn ? await loadActiveAiSubscription(params.store.store_id) : null
  if (billingOn && !subscription) {
    return {
      ok: false,
      reason: 'This store needs an active AI plan. Buy Starter or Pro on Pricing.',
    }
  }
  if (!isAiOn(params.store.platform_granted) && !subscription) {
    return { ok: false, reason: 'Platform AI has not been granted to this store' }
  }
  if (!platformKeyConfigured(params.platform)) {
    return { ok: false, reason: 'Platform AI API key is not configured' }
  }

  const quota = await checkPlatformQuota({
    storeId: params.store.store_id,
    storeRequestLimit:
      params.store.monthly_request_limit || subscription?.monthly_request_limit || 0,
    storeTokenLimit: params.store.monthly_token_limit || subscription?.monthly_token_limit || 0,
    defaultRequestLimit: params.platform.default_monthly_request_limit,
    defaultTokenLimit: params.platform.default_monthly_token_limit,
    platformRequestLimit: params.platform.platform_monthly_request_limit,
    platformTokenLimit: params.platform.platform_monthly_token_limit,
  })
  if (!quota.ok) return { ok: false, reason: quota.reason }

  return {
    ok: true,
    credentials: {
      source: AI_KEY_MODE.Platform,
      provider: params.platform.provider,
      baseUrl: params.platform.base_url || String(process.env.PLATFORM_AI_BASE_URL || params.store.base_url),
      apiKey: decryptPlatformApiKey(params.platform),
      model: params.platform.model || String(process.env.PLATFORM_AI_MODEL || params.store.model),
      planCode: params.store.plan_code || params.platform.default_plan_code,
    },
  }
}

/** Platform-admin features use the platform key only, and only platform-wide caps. */
export async function resolvePlatformAiCredentials(): Promise<
  { ok: true; credentials: ResolvedAiCredentials } | { ok: false; reason: string }
> {
  const platform = await getOrCreatePlatformAiSettings()
  if (!isAiOn(platform.enabled)) {
    return { ok: false, reason: 'Platform AI is not enabled' }
  }
  if (!platformKeyConfigured(platform)) {
    return { ok: false, reason: 'Platform AI API key is not configured' }
  }

  const limits = {
    requestLimit: Math.max(0, Number(platform.platform_monthly_request_limit) || 0),
    tokenLimit: Math.max(0, Number(platform.platform_monthly_token_limit) || 0),
  }
  if (limits.requestLimit > 0 || limits.tokenLimit > 0) {
    const used = await loadPlatformUsageTotals()
    const check = evaluateQuota(used, limits)
    if (!check.ok) {
      return {
        ok: false,
        reason:
          check.reason === 'Monthly AI request quota reached'
            ? 'Platform monthly AI request quota reached'
            : 'Platform monthly AI token quota reached',
      }
    }
  }

  return {
    ok: true,
    credentials: {
      source: AI_KEY_MODE.Platform,
      provider: platform.provider,
      baseUrl: platform.base_url || String(process.env.PLATFORM_AI_BASE_URL || ''),
      apiKey: decryptPlatformApiKey(platform),
      model: platform.model || String(process.env.PLATFORM_AI_MODEL || ''),
      planCode: platform.default_plan_code,
    },
  }
}

export async function loadAiAccessStatus(
  storeId: number,
  ownerUserId: number
): Promise<AiAccessStatus> {
  const [store, platform] = await Promise.all([
    getOrCreateStoreAiSettings(storeId, ownerUserId),
    getOrCreatePlatformAiSettings(),
  ])
  const periodKey = currentUsagePeriod()
  const usage = await loadStoreUsageTotals(storeId, periodKey)
  const billingEnabled = await isAiBillingEnabled()
  const subscription = await loadActiveAiSubscription(storeId)
  const requestLimit = resolveEffectiveLimit(
    store.monthly_request_limit || subscription?.monthly_request_limit || 0,
    platform.default_monthly_request_limit
  )
  const tokenLimit = resolveEffectiveLimit(
    store.monthly_token_limit || subscription?.monthly_token_limit || 0,
    platform.default_monthly_token_limit
  )
  const resolved = await resolveAiCredentials({ store, platform })

  return {
    available: resolved.ok,
    reason: resolved.ok ? '' : resolved.reason,
    enabled: isAiOn(store.enabled),
    keyMode: normalizeAiKeyMode(store.key_mode),
    source: resolved.ok ? resolved.credentials.source : null,
    platformGranted: isAiOn(store.platform_granted) || Boolean(subscription),
    platformEnabled: isAiOn(platform.enabled) && platformKeyConfigured(platform),
    planCode: subscription?.plan_code || store.plan_code,
    billingEnabled,
    subscription: serializeAiSubscription(subscription),
    periodKey,
    usage: {
      platformRequests: usage.platform.requests,
      platformTokens: usage.platform.tokens,
      byokRequests: usage.byok.requests,
      byokTokens: usage.byok.tokens,
    },
    quota: {
      requestLimit,
      tokenLimit,
      requestsRemaining: quotaRemaining(usage.platform.requests, requestLimit),
      tokensRemaining: quotaRemaining(usage.platform.tokens, tokenLimit),
    },
  }
}
