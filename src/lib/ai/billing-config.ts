export type BillingConfig = {
  enabled: boolean
  storeId: number
  chainId: number
  network: number
  crypto: string
  currency: string
  address: string
  source: 'database' | 'env' | 'none'
}

export type BillingSettingsRow = {
  billing_store_id?: number | null
  billing_chain_id?: number | null
  billing_network?: number | null
  billing_crypto?: string | null
  billing_currency?: string | null
  billing_address?: string | null
  billing_configured?: number | null
}

/** CPS payment chain id for TRON. Kept local so tests need not load invoice helpers. */
const DEFAULT_BILLING_CHAIN_ID = 6

function normalizeNetwork(value: unknown): number {
  return Number(value) === 2 ? 2 : 1
}

function normalizeChainId(value: unknown): number {
  const chainId = Number(value)
  return chainId > 0 ? chainId : DEFAULT_BILLING_CHAIN_ID
}

export function getEnvAiBillingConfig(): BillingConfig {
  const storeId = Number(process.env.PLATFORM_BILLING_STORE_ID || 0)
  const chainId = Number(process.env.PLATFORM_BILLING_CHAIN_ID || DEFAULT_BILLING_CHAIN_ID)
  const network = normalizeNetwork(process.env.PLATFORM_BILLING_NETWORK || 1)
  const crypto = String(process.env.PLATFORM_BILLING_CRYPTO || 'USDT').trim() || 'USDT'
  const currency = String(process.env.PLATFORM_BILLING_CURRENCY || 'USD').trim() || 'USD'
  return {
    enabled: storeId > 0,
    storeId: storeId > 0 ? storeId : 0,
    chainId: normalizeChainId(chainId),
    network,
    crypto,
    currency,
    address: '',
    source: storeId > 0 ? 'env' : 'none',
  }
}

/** Prefer saved admin billing settings; fall back to env for existing hosted installs. */
export function resolveAiBillingConfig(row?: BillingSettingsRow | null): BillingConfig {
  const configured = Number(row?.billing_configured || 0) === 1
  const storeId = Number(row?.billing_store_id || 0)
  if (configured) {
    return {
      enabled: storeId > 0,
      storeId: storeId > 0 ? storeId : 0,
      chainId: normalizeChainId(row?.billing_chain_id),
      network: normalizeNetwork(row?.billing_network),
      crypto: String(row?.billing_crypto || 'USDT').trim() || 'USDT',
      currency: String(row?.billing_currency || 'USD').trim() || 'USD',
      address: String(row?.billing_address || '').trim(),
      source: storeId > 0 ? 'database' : 'none',
    }
  }
  if (storeId > 0) {
    return {
      enabled: true,
      storeId,
      chainId: normalizeChainId(row?.billing_chain_id),
      network: normalizeNetwork(row?.billing_network),
      crypto: String(row?.billing_crypto || 'USDT').trim() || 'USDT',
      currency: String(row?.billing_currency || 'USD').trim() || 'USD',
      address: String(row?.billing_address || '').trim(),
      source: 'database',
    }
  }
  return getEnvAiBillingConfig()
}

export function getAiBillingConfig(): BillingConfig {
  return getEnvAiBillingConfig()
}

export function isAiBillingEnabled(): boolean {
  return getAiBillingConfig().enabled
}
