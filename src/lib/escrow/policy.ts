import { prisma } from '@/lib/prisma'
import { ESCROW_STATUS, PAYOUT_SOURCE_TYPE } from '@/packages/constants'
import { getOrCreateEscrowSettings, isEscrowPayoutsPaused } from './settings'

/**
 * When allow_payout_before_release=2, block completing/sending payouts that target a
 * still-held escrow invoice — except EscrowRefund (buyer refund while held).
 * When payouts_paused=1, block all escrow-related payout execution.
 */
export async function assertPayoutAllowedUnderEscrowPolicy(params: {
  storeId: number
  userId: number
  sourceType: string
  externalPaymentId: number | bigint
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const settings = await getOrCreateEscrowSettings(params.storeId, params.userId)

  const isEscrowSource =
    params.sourceType === PAYOUT_SOURCE_TYPE.EscrowPlatform ||
    params.sourceType === PAYOUT_SOURCE_TYPE.EscrowBeneficiary ||
    params.sourceType === PAYOUT_SOURCE_TYPE.EscrowRefund

  if (isEscrowPayoutsPaused(settings) && isEscrowSource) {
    return {
      ok: false,
      message: 'Escrow payouts are paused for this store (emergency pause)',
    }
  }

  if (params.sourceType === PAYOUT_SOURCE_TYPE.EscrowRefund) {
    return { ok: true }
  }
  if (
    params.sourceType === PAYOUT_SOURCE_TYPE.EscrowPlatform ||
    params.sourceType === PAYOUT_SOURCE_TYPE.EscrowBeneficiary
  ) {
    return { ok: true }
  }

  if (Number(settings.allow_payout_before_release) === 1) {
    return { ok: true }
  }

  const held = await prisma.invoices.findFirst({
    where: {
      store_id: params.storeId,
      order_id: params.externalPaymentId,
      escrow_status: ESCROW_STATUS.Held,
      status: 1,
    },
    select: { id: true, order_id: true },
  })
  if (held) {
    return {
      ok: false,
      message:
        'Store policy blocks payouts for held escrow invoices until release (allow_payout_before_release=off)',
    }
  }
  return { ok: true }
}
