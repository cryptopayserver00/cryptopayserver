import { prisma } from '@/lib/prisma'
import { decryptSecret, encryptSecret } from '@/lib/crypto/secrets'
import {
  AI_DEFAULT_BASE_URL,
  AI_DEFAULT_MODEL,
  AI_DEFAULT_MONTHLY_REQUEST_LIMIT,
  AI_DEFAULT_MONTHLY_TOKEN_LIMIT,
  AI_FLAG,
  AI_PLAN_NONE,
  isAiOn,
  maskSecretTail,
  normalizeAiBaseUrl,
  normalizeAiFlag,
  normalizeAiKeyMode,
  normalizeAiModel,
  normalizeAiProvider,
  normalizePlanCode,
  normalizeQuotaLimit,
  type AiKeyMode,
} from './constants'

export type PlatformAiSettingsRow = {
  id: number
  enabled: number
  provider: string
  base_url: string
  api_key: string
  model: string
  default_monthly_request_limit: number
  default_monthly_token_limit: number
  platform_monthly_request_limit: number
  platform_monthly_token_limit: number
  default_plan_code: string
  billing_store_id: number
  billing_chain_id: number
  billing_network: number
  billing_crypto: string
  billing_currency: string
  billing_address: string
  billing_configured: number
}

export type StoreAiSettingsRow = {
  id: number
  user_id: number
  store_id: number
  enabled: number
  key_mode: string
  provider: string
  base_url: string
  api_key: string
  model: string
  platform_granted: number
  monthly_request_limit: number
  monthly_token_limit: number
  plan_code: string
}

function envPlatformKey(): string {
  return String(process.env.PLATFORM_AI_API_KEY || '').trim()
}

export function platformKeyConfigured(row: PlatformAiSettingsRow): boolean {
  if (String(row.api_key || '').trim()) return true
  return Boolean(envPlatformKey())
}

export function decryptPlatformApiKey(row: PlatformAiSettingsRow): string {
  const stored = String(row.api_key || '').trim()
  if (stored) return decryptSecret(stored)
  return envPlatformKey()
}

export function decryptStoreApiKey(row: StoreAiSettingsRow): string {
  const stored = String(row.api_key || '').trim()
  if (!stored) return ''
  return decryptSecret(stored)
}

export async function getOrCreatePlatformAiSettings(): Promise<PlatformAiSettingsRow> {
  const existing = await prisma.platform_ai_settings.findFirst({ where: { id: 1 } })
  if (existing) return existing
  return prisma.platform_ai_settings.create({
    data: {
      id: 1,
      enabled: AI_FLAG.Off,
      provider: normalizeAiProvider('openai_compatible'),
      base_url: normalizeAiBaseUrl(process.env.PLATFORM_AI_BASE_URL, AI_DEFAULT_BASE_URL),
      api_key: '',
      model: normalizeAiModel(process.env.PLATFORM_AI_MODEL, AI_DEFAULT_MODEL),
      default_monthly_request_limit: AI_DEFAULT_MONTHLY_REQUEST_LIMIT,
      default_monthly_token_limit: AI_DEFAULT_MONTHLY_TOKEN_LIMIT,
      platform_monthly_request_limit: 0,
      platform_monthly_token_limit: 0,
      default_plan_code: AI_PLAN_NONE,
      billing_store_id: 0,
      billing_chain_id: 6,
      billing_network: 1,
      billing_crypto: 'USDT',
      billing_currency: 'USD',
      billing_address: '',
      billing_configured: 0,
      status: 1,
    },
  })
}

export async function getOrCreateStoreAiSettings(
  storeId: number,
  ownerUserId: number
): Promise<StoreAiSettingsRow> {
  const existing = await prisma.store_ai_settings.findFirst({
    where: { store_id: storeId, status: 1 },
  })
  if (existing) return existing
  return prisma.store_ai_settings.create({
    data: {
      user_id: ownerUserId,
      store_id: storeId,
      enabled: AI_FLAG.Off,
      key_mode: 'platform',
      provider: normalizeAiProvider('openai_compatible'),
      base_url: AI_DEFAULT_BASE_URL,
      api_key: '',
      model: AI_DEFAULT_MODEL,
      platform_granted: AI_FLAG.Off,
      monthly_request_limit: 0,
      monthly_token_limit: 0,
      plan_code: AI_PLAN_NONE,
      status: 1,
    },
  })
}

export function serializePlatformAiSettings(row: PlatformAiSettingsRow) {
  const stored = String(row.api_key || '').trim()
  let tail = ''
  if (stored) {
    try {
      tail = maskSecretTail(decryptSecret(stored))
    } catch {
      tail = '••••'
    }
  } else if (envPlatformKey()) {
    tail = maskSecretTail(envPlatformKey())
  }
  return {
    enabled: isAiOn(row.enabled),
    provider: row.provider,
    baseUrl: row.base_url,
    model: row.model,
    hasApiKey: platformKeyConfigured(row),
    apiKeyTail: tail,
    apiKeySource: stored ? 'database' : envPlatformKey() ? 'env' : 'none',
    defaultMonthlyRequestLimit: row.default_monthly_request_limit,
    defaultMonthlyTokenLimit: row.default_monthly_token_limit,
    platformMonthlyRequestLimit: row.platform_monthly_request_limit,
    platformMonthlyTokenLimit: row.platform_monthly_token_limit,
    defaultPlanCode: row.default_plan_code,
  }
}

export function serializeStoreAiSettings(params: {
  store: StoreAiSettingsRow
  platform: PlatformAiSettingsRow
}) {
  const stored = String(params.store.api_key || '').trim()
  let tail = ''
  if (stored) {
    try {
      tail = maskSecretTail(decryptSecret(stored))
    } catch {
      tail = '••••'
    }
  }
  return {
    enabled: isAiOn(params.store.enabled),
    keyMode: normalizeAiKeyMode(params.store.key_mode),
    provider: params.store.provider,
    baseUrl: params.store.base_url,
    model: params.store.model,
    hasApiKey: Boolean(stored),
    apiKeyTail: tail,
    platformGranted: isAiOn(params.store.platform_granted),
    platformEnabled: isAiOn(params.platform.enabled) && platformKeyConfigured(params.platform),
    monthlyRequestLimit: params.store.monthly_request_limit,
    monthlyTokenLimit: params.store.monthly_token_limit,
    planCode: params.store.plan_code || AI_PLAN_NONE,
    defaultMonthlyRequestLimit: params.platform.default_monthly_request_limit,
    defaultMonthlyTokenLimit: params.platform.default_monthly_token_limit,
  }
}

export function applyStoreAiUpdate(body: Record<string, unknown>, current: StoreAiSettingsRow) {
  const nextKey = typeof body.api_key === 'string' ? body.api_key.trim() : undefined
  const clearKey = body.clear_api_key === true || body.clear_api_key === 1
  let apiKey = current.api_key
  if (clearKey) apiKey = ''
  else if (nextKey) apiKey = encryptSecret(nextKey)

  return {
    enabled: body.enabled === undefined ? current.enabled : normalizeAiFlag(body.enabled, current.enabled),
    key_mode: body.key_mode === undefined ? current.key_mode : normalizeAiKeyMode(body.key_mode),
    provider: normalizeAiProvider(body.provider ?? current.provider),
    base_url:
      body.base_url === undefined
        ? current.base_url
        : normalizeAiBaseUrl(body.base_url, current.base_url),
    api_key: apiKey,
    model: body.model === undefined ? current.model : normalizeAiModel(body.model, current.model),
  }
}

export function applyPlatformAiUpdate(
  body: Record<string, unknown>,
  current: PlatformAiSettingsRow
) {
  const nextKey = typeof body.api_key === 'string' ? body.api_key.trim() : undefined
  const clearKey = body.clear_api_key === true || body.clear_api_key === 1
  let apiKey = current.api_key
  if (clearKey) apiKey = ''
  else if (nextKey) apiKey = encryptSecret(nextKey)

  return {
    enabled: body.enabled === undefined ? current.enabled : normalizeAiFlag(body.enabled, current.enabled),
    provider: normalizeAiProvider(body.provider ?? current.provider),
    base_url:
      body.base_url === undefined
        ? current.base_url
        : normalizeAiBaseUrl(body.base_url, current.base_url),
    api_key: apiKey,
    model: body.model === undefined ? current.model : normalizeAiModel(body.model, current.model),
    default_monthly_request_limit:
      body.default_monthly_request_limit === undefined
        ? current.default_monthly_request_limit
        : normalizeQuotaLimit(body.default_monthly_request_limit, current.default_monthly_request_limit),
    default_monthly_token_limit:
      body.default_monthly_token_limit === undefined
        ? current.default_monthly_token_limit
        : normalizeQuotaLimit(body.default_monthly_token_limit, current.default_monthly_token_limit),
    platform_monthly_request_limit:
      body.platform_monthly_request_limit === undefined
        ? current.platform_monthly_request_limit
        : normalizeQuotaLimit(body.platform_monthly_request_limit, current.platform_monthly_request_limit),
    platform_monthly_token_limit:
      body.platform_monthly_token_limit === undefined
        ? current.platform_monthly_token_limit
        : normalizeQuotaLimit(body.platform_monthly_token_limit, current.platform_monthly_token_limit),
    default_plan_code:
      body.default_plan_code === undefined
        ? current.default_plan_code
        : normalizePlanCode(body.default_plan_code),
  }
}

function normalizeBillingChainId(value: unknown, fallback: number): number {
  const chainId = Number(value)
  return chainId > 0 ? chainId : fallback
}

function normalizeBillingNetwork(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === '') return fallback === 2 ? 2 : 1
  return Number(value) === 2 ? 2 : 1
}

function normalizeBillingToken(value: unknown, fallback: string, max: number): string {
  const next = String(value ?? '').trim()
  if (!next) return fallback
  return next.slice(0, max)
}

export function applyPlatformAiBillingUpdate(
  body: Record<string, unknown>,
  current: PlatformAiSettingsRow
) {
  const storeIdRaw = body.billing_store_id
  const storeId =
    storeIdRaw === undefined || storeIdRaw === null || storeIdRaw === ''
      ? current.billing_store_id
      : Math.max(0, Number(storeIdRaw) || 0)
  return {
    billing_configured: 1,
    billing_store_id: storeId,
    billing_chain_id: normalizeBillingChainId(body.billing_chain_id, current.billing_chain_id || 6),
    billing_network: normalizeBillingNetwork(body.billing_network, current.billing_network || 1),
    billing_crypto: normalizeBillingToken(body.billing_crypto, current.billing_crypto || 'USDT', 16),
    billing_currency: normalizeBillingToken(
      body.billing_currency,
      current.billing_currency || 'USD',
      16
    ),
    billing_address:
      body.billing_address === undefined
        ? current.billing_address
        : String(body.billing_address || '').trim().slice(0, 256),
  }
}

export type ResolvedAiCredentials = {
  source: AiKeyMode
  provider: string
  baseUrl: string
  apiKey: string
  model: string
  planCode: string
}
