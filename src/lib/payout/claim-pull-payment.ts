import {
  PAYOUT_SOURCE_TYPE,
  PAYOUT_STATUS,
  PULL_PAYMENT_STATUS,
} from '@/packages/constants'
import { prisma } from '@/lib/prisma'
import { LOCKED_TX_OPTIONS, lockPullPaymentRow } from '@/lib/db/row-lock'
import { BigCmp, BigIsPositive, BigSub, GenerateOrderIDByTime } from '@/utils/number'

import { payoutScreeningGate, screenStoreAddress } from '@/lib/risk/address-screen'

export type ClaimPullPaymentInput = {
  externalPaymentId: number
  network: number
  chainId: number
  address: string
  currency: string
  crypto: string
  amount: number
  amountStr: string
  cryptoAmount: number
}

export type ClaimPullPaymentResult =
  | { ok: true; payout: Awaited<ReturnType<typeof prisma.payouts.create>> }
  | { ok: false; error: string }

/**
 * Create one pull-payment claim. Locks the pull payment row first so concurrent
 * claims cannot both observe the same remaining balance.
 */
export async function createPullPaymentClaim(
  input: ClaimPullPaymentInput
): Promise<ClaimPullPaymentResult> {
  const payoutId = GenerateOrderIDByTime()

  const result = await prisma.$transaction(async (tx) => {
    const locked = await lockPullPaymentRow(tx, input.externalPaymentId)
    if (!locked) {
      return { error: 'Invalid find' as const }
    }

    const pull_payment = await tx.pull_payments.findFirst({
      where: {
        pull_payment_id: input.externalPaymentId,
        status: 1,
      },
      select: {
        user_id: true,
        store_id: true,
        network: true,
        currency: true,
        amount: true,
        show_auto_approve_claim: true,
        expiration_at: true,
        pull_payment_status: true,
      },
    })

    if (!pull_payment) {
      return { error: 'Invalid find' as const }
    }

    const store = await tx.stores.findFirst({
      where: { id: pull_payment.store_id, status: 1 },
      select: { id: true },
    })
    if (!store) {
      return { error: 'Store unavailable' as const }
    }

    if (pull_payment.pull_payment_status !== PULL_PAYMENT_STATUS.Active) {
      return { error: 'Pull payment not active' as const }
    }

    if (
      pull_payment.expiration_at &&
      new Date(pull_payment.expiration_at).getTime() < Date.now()
    ) {
      return { error: 'Pull payment expired' as const }
    }

    if (input.network !== pull_payment.network) {
      return { error: 'Invalid network' as const }
    }

    if (input.currency && input.currency !== pull_payment.currency) {
      return { error: 'Invalid currency' as const }
    }

    const claimed = await tx.payouts.aggregate({
      where: {
        external_payment_id: input.externalPaymentId,
        source_type: PAYOUT_SOURCE_TYPE.PullPayment,
        status: 1,
        NOT: { payout_status: PAYOUT_STATUS.Cancelled },
      },
      _sum: { amount: true },
    })
    const poolAmount = String(pull_payment.amount ?? 0)
    if (!BigIsPositive(poolAmount)) {
      return { error: 'Invalid pull payment amount' as const }
    }
    const claimedTotal = String(claimed._sum.amount || 0)
    if (BigCmp(claimedTotal, '0') < 0) {
      return { error: 'Invalid claimed total' as const }
    }
    const remaining = BigSub(poolAmount, claimedTotal)
    if (BigCmp(input.amountStr, remaining) > 0) {
      return { error: 'Amount exceeds remaining pull payment balance' as const }
    }

    const screening = payoutScreeningGate(
      await screenStoreAddress({
        network: input.network,
        chainId: input.chainId,
        address: input.address,
      })
    )
    if (screening.reject) {
      return { error: screening.reject }
    }

    const payoutStatus =
      screening.forceApproval || pull_payment.show_auto_approve_claim !== 1
        ? PAYOUT_STATUS.AwaitingApproval
        : PAYOUT_STATUS.AwaitingPayment

    const payout = await tx.payouts.create({
      data: {
        user_id: pull_payment.user_id,
        store_id: pull_payment.store_id,
        network: input.network,
        chain_id: input.chainId,
        payout_id: payoutId,
        address: input.address,
        source_type: PAYOUT_SOURCE_TYPE.PullPayment,
        currency: input.currency,
        amount: input.amount,
        crypto: input.crypto,
        crypto_amount: input.cryptoAmount,
        external_payment_id: input.externalPaymentId,
        payout_status: payoutStatus,
        status: 1,
      },
    })

    return { payout }
  }, LOCKED_TX_OPTIONS)

  if ('error' in result && result.error) {
    return { ok: false, error: result.error }
  }
  if (!('payout' in result) || !result.payout) {
    return { ok: false, error: 'Invalid find' }
  }
  return { ok: true, payout: result.payout }
}
