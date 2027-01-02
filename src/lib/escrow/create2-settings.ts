import { CHAINS } from '@/packages/constants/blockchain/chain'
import type { CpsNetworkId } from '@/lib/network'

export type Create2SettingsSlice = {
  create2_factory_address: string
  create2_implementation_address: string
  create2_treasury_address: string
  create2_by_network?: string | null
}

export type Create2NetworkBundle = {
  factory: string
  implementation: string
  treasury: string
}

type Create2ByNetworkMap = Record<string, Create2NetworkBundle>

export function create2ConfigKey(chainId: number, network: CpsNetworkId | number): string {
  const chain = Number(chainId) || CHAINS.TRON
  const net = Number(network) === 1 ? 1 : 2
  if (chain === CHAINS.TRON) return String(net)
  return `${chain}:${net}`
}

export function parseCreate2ByNetwork(raw: unknown): Create2ByNetworkMap {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Create2ByNetworkMap = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue
      const row = value as Record<string, unknown>
      out[key] = {
        factory: String(row.factory || '').trim(),
        implementation: String(row.implementation || '').trim(),
        treasury: String(row.treasury || '').trim(),
      }
    }
    return out
  } catch {
    return {}
  }
}

function bundleFilled(bundle: Create2NetworkBundle | undefined): bundle is Create2NetworkBundle {
  return Boolean(bundle && (bundle.factory || bundle.implementation || bundle.treasury))
}

/** Resolve CREATE2 addresses for a CPS chain + network. Legacy `"1"`/`"2"` keys remain Tron. */
export function getCreate2BundleForChain(
  settings: Create2SettingsSlice,
  chainId: number,
  network: CpsNetworkId
): Create2NetworkBundle {
  const chain = Number(chainId) || CHAINS.TRON
  const map = parseCreate2ByNetwork(settings.create2_by_network)
  const keyed = map[`${chain}:${network}`] || (chain === CHAINS.TRON ? map[String(network)] : undefined)
  if (bundleFilled(keyed)) {
    return keyed
  }
  if (chain === CHAINS.TRON && network === 1) {
    return {
      factory: String(settings.create2_factory_address || '').trim(),
      implementation: String(settings.create2_implementation_address || '').trim(),
      treasury: String(settings.create2_treasury_address || '').trim(),
    }
  }
  return { factory: '', implementation: '', treasury: '' }
}

/** Legacy helper: Tron CREATE2 bundle for a CPS network. */
export function getCreate2BundleForNetwork(
  settings: Create2SettingsSlice,
  network: CpsNetworkId
): Create2NetworkBundle {
  return getCreate2BundleForChain(settings, CHAINS.TRON, network)
}

export function withCreate2ForChain<T extends Create2SettingsSlice>(
  settings: T,
  chainId: number,
  network: CpsNetworkId
): T {
  const bundle = getCreate2BundleForChain(settings, chainId, network)
  return {
    ...settings,
    create2_factory_address: bundle.factory,
    create2_implementation_address: bundle.implementation,
    create2_treasury_address: bundle.treasury,
  }
}

export function withCreate2ForNetwork<T extends Create2SettingsSlice>(
  settings: T,
  network: CpsNetworkId
): T {
  return withCreate2ForChain(settings, CHAINS.TRON, network)
}

export function buildCreate2ByNetworkUpdate(params: {
  current: Create2SettingsSlice
  network: CpsNetworkId
  chainId?: number
  factory?: string
  implementation?: string
  treasury?: string
}): {
  create2_by_network: string
  create2_factory_address?: string
  create2_implementation_address?: string
  create2_treasury_address?: string
} {
  const chainId = Number(params.chainId) || CHAINS.TRON
  const map = parseCreate2ByNetwork(params.current.create2_by_network)
  const prev = getCreate2BundleForChain(params.current, chainId, params.network)
  const next: Create2NetworkBundle = {
    factory:
      params.factory !== undefined ? String(params.factory).trim() : prev.factory,
    implementation:
      params.implementation !== undefined
        ? String(params.implementation).trim()
        : prev.implementation,
    treasury:
      params.treasury !== undefined ? String(params.treasury).trim() : prev.treasury,
  }
  map[`${chainId}:${params.network}`] = next
  if (chainId === CHAINS.TRON) {
    map[String(params.network)] = next
  }

  const data: {
    create2_by_network: string
    create2_factory_address?: string
    create2_implementation_address?: string
    create2_treasury_address?: string
  } = {
    create2_by_network: JSON.stringify(map),
  }

  if (chainId === CHAINS.TRON && params.network === 1) {
    data.create2_factory_address = next.factory
    data.create2_implementation_address = next.implementation
    data.create2_treasury_address = next.treasury
  }

  return data
}
