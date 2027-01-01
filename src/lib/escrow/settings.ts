import { prisma } from '@/lib/prisma'
import { DEPOSIT_MODE } from '@/packages/constants'
import { parseBeneficiaryAllowlist } from './allowlist'
import type { CpsNetworkId } from '@/lib/network'

export type EscrowSettingsRow = {
  id: number
  user_id: number
  store_id: number
  enabled: number
  deposit_mode: string
  platform_fee_bps: number
  platform_address: string
  allow_payout_before_release: number
  create2_factory_address: string
  create2_implementation_address: string
  create2_treasury_address: string
  create2_by_network?: string | null
  beneficiary_allowlist: string
  require_beneficiary_allowlist: number
  payouts_paused: number
  auto_sweep: number
  require_api_reason?: number
  share_receipts_on_checkout?: number
  status: number
}

export type Create2NetworkBundle = {
  factory: string
  implementation: string
  treasury: string
}

type Create2ByNetworkMap = Record<string, Create2NetworkBundle>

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

/** Resolve CREATE2 addresses for a CPS network. Legacy flat columns = mainnet (1) fallback. */
export function getCreate2BundleForNetwork(
  settings: Pick<
    EscrowSettingsRow,
    | 'create2_factory_address'
    | 'create2_implementation_address'
    | 'create2_treasury_address'
    | 'create2_by_network'
  >,
  network: CpsNetworkId
): Create2NetworkBundle {
  const map = parseCreate2ByNetwork(settings.create2_by_network)
  const keyed = map[String(network)]
  if (
    keyed &&
    (keyed.factory || keyed.implementation || keyed.treasury)
  ) {
    return keyed
  }
  if (network === 1) {
    return {
      factory: String(settings.create2_factory_address || '').trim(),
      implementation: String(settings.create2_implementation_address || '').trim(),
      treasury: String(settings.create2_treasury_address || '').trim(),
    }
  }
  return { factory: '', implementation: '', treasury: '' }
}

export function withCreate2ForNetwork(
  settings: EscrowSettingsRow,
  network: CpsNetworkId
): EscrowSettingsRow {
  const bundle = getCreate2BundleForNetwork(settings, network)
  return {
    ...settings,
    create2_factory_address: bundle.factory,
    create2_implementation_address: bundle.implementation,
    create2_treasury_address: bundle.treasury,
  }
}

export function buildCreate2ByNetworkUpdate(params: {
  current: EscrowSettingsRow
  network: CpsNetworkId
  factory?: string
  implementation?: string
  treasury?: string
}): {
  create2_by_network: string
  create2_factory_address?: string
  create2_implementation_address?: string
  create2_treasury_address?: string
} {
  const map = parseCreate2ByNetwork(params.current.create2_by_network)
  const prev = getCreate2BundleForNetwork(params.current, params.network)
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
  map[String(params.network)] = next

  const data: {
    create2_by_network: string
    create2_factory_address?: string
    create2_implementation_address?: string
    create2_treasury_address?: string
  } = {
    create2_by_network: JSON.stringify(map),
  }

  // Keep legacy flat columns as mainnet mirror for older readers.
  if (params.network === 1) {
    data.create2_factory_address = next.factory
    data.create2_implementation_address = next.implementation
    data.create2_treasury_address = next.treasury
  }

  return data
}

/** Load escrow settings or seed a disabled default row for the store. */
export async function getOrCreateEscrowSettings(
  storeId: number,
  ownerUserId: number
): Promise<EscrowSettingsRow> {
  const existing = await prisma.escrow_settings.findFirst({
    where: { store_id: storeId, status: 1 },
  })
  if (existing) return existing as EscrowSettingsRow

  try {
    return (await prisma.escrow_settings.create({
      data: {
        user_id: ownerUserId,
        store_id: storeId,
        enabled: 2,
        deposit_mode: DEPOSIT_MODE.Fixed,
        platform_fee_bps: 2000,
        platform_address: '',
        allow_payout_before_release: 2,
        create2_factory_address: '',
        create2_implementation_address: '',
        create2_treasury_address: '',
        create2_by_network: '{}',
        beneficiary_allowlist: '[]',
        require_beneficiary_allowlist: 2,
        payouts_paused: 2,
        auto_sweep: 2,
        require_api_reason: 2,
        share_receipts_on_checkout: 2,
        status: 1,
      },
    })) as EscrowSettingsRow
  } catch (e) {
    const raced = await prisma.escrow_settings.findFirst({
      where: { store_id: storeId, status: 1 },
    })
    if (raced) return raced as EscrowSettingsRow
    throw e
  }
}

export function isEscrowEnabled(settings: Pick<EscrowSettingsRow, 'enabled'> | null | undefined) {
  return Boolean(settings && settings.enabled === 1)
}

export function isEscrowPayoutsPaused(
  settings: Pick<EscrowSettingsRow, 'payouts_paused'> | null | undefined
) {
  return Boolean(settings && settings.payouts_paused === 1)
}

export function normalizeDepositMode(raw: unknown): string {
  const mode = String(raw || DEPOSIT_MODE.Fixed).toLowerCase()
  if (mode === DEPOSIT_MODE.Create2) return DEPOSIT_MODE.Create2
  return DEPOSIT_MODE.Fixed
}

export function normalizePlatformFeeBps(raw: unknown): number | null {
  const n = Number(raw)
  if (!Number.isFinite(n)) return null
  const bps = Math.trunc(n)
  if (bps < 0 || bps > 10000) return null
  return bps
}

export function serializeEscrowSettings(
  settings: EscrowSettingsRow,
  network: CpsNetworkId = 1
) {
  const scoped = withCreate2ForNetwork(settings, network)
  return {
    id: settings.id,
    storeId: settings.store_id,
    network,
    enabled: settings.enabled,
    depositMode: settings.deposit_mode,
    platformFeeBps: settings.platform_fee_bps,
    platformAddress: settings.platform_address,
    allowPayoutBeforeRelease: settings.allow_payout_before_release,
    create2FactoryAddress: scoped.create2_factory_address,
    create2ImplementationAddress: scoped.create2_implementation_address,
    create2TreasuryAddress: scoped.create2_treasury_address,
    beneficiaryAllowlist: parseBeneficiaryAllowlist(settings.beneficiary_allowlist),
    requireBeneficiaryAllowlist: settings.require_beneficiary_allowlist,
    payoutsPaused: settings.payouts_paused,
    autoSweep: settings.auto_sweep ?? 2,
    requireApiReason: settings.require_api_reason ?? 2,
    shareReceiptsOnCheckout: settings.share_receipts_on_checkout ?? 2,
  }
}
