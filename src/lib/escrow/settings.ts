import { prisma } from '@/lib/prisma'
import { DEPOSIT_MODE } from '@/packages/constants'
import { parseBeneficiaryAllowlist } from './allowlist'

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
  beneficiary_allowlist: string
  require_beneficiary_allowlist: number
  payouts_paused: number
  status: number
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

  return prisma.escrow_settings.create({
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
      beneficiary_allowlist: '[]',
      require_beneficiary_allowlist: 2,
      payouts_paused: 2,
      status: 1,
    },
  }) as Promise<EscrowSettingsRow>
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

export function serializeEscrowSettings(settings: EscrowSettingsRow) {
  return {
    id: settings.id,
    storeId: settings.store_id,
    enabled: settings.enabled,
    depositMode: settings.deposit_mode,
    platformFeeBps: settings.platform_fee_bps,
    platformAddress: settings.platform_address,
    allowPayoutBeforeRelease: settings.allow_payout_before_release,
    create2FactoryAddress: settings.create2_factory_address,
    create2ImplementationAddress: settings.create2_implementation_address,
    create2TreasuryAddress: settings.create2_treasury_address,
    beneficiaryAllowlist: parseBeneficiaryAllowlist(settings.beneficiary_allowlist),
    requireBeneficiaryAllowlist: settings.require_beneficiary_allowlist,
    payoutsPaused: settings.payouts_paused,
  }
}
