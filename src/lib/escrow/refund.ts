import Big from 'big.js'
import { prisma } from '@/lib/prisma'
import {
  ESCROW_STATUS,
  PAYOUT_SOURCE_TYPE,
  PAYOUT_STATUS,
} from '@/packages/constants'
import { GenerateOrderIDByTime, RoundToTokenDecimals } from '@/utils/number'
import { resolveInvoiceTokenDecimals } from '@/utils/invoice-format'
import { WEB3 } from '@/packages/web3'
import { CHAINS } from '@/packages/constants/blockchain'
import { isFullEscrowRefund, remainingEscrowCryptoAmount } from './remaining'
import { getOrCreateEscrowSettings, isEscrowPayoutsPaused } from './settings'
import { LOCKED_TX_OPTIONS, lockInvoiceRow, type TxClient } from '@/lib/db/row-lock'
import { closeOpenPayoutProposals } from '@/lib/payout/cancel-proposals'
import { payoutScreeningGate, screenStoreAddress } from '@/lib/risk/address-screen'

export const REFUND_PHASE = {
  Held: 'held',
  PostRelease: 'post_release',
} as const

export type RefundEscrowInput = {
  storeId: number
  orderId: number
  refundId: string
  /** When omitted, refunds the full remaining amount for the active phase. */
  cryptoAmount?: string | number | null
  /** Optional fiat amount for the payout row (defaults to proportional). */
  amount?: string | number | null
  refundAddress?: string | null
  createPayout?: boolean
  /**
   * Allow refunds after escrow release.
   * Creates an EscrowRefund payout from treasury accounting; does not reverse escrow_status.
   */
  allowPostRelease?: boolean
  /** When true on full post-release refund, cancel unpaid EscrowPlatform/EscrowBeneficiary payouts. */
  cancelUnpaidSplitPayouts?: boolean
  /** Appended to the post-release invoice event (actor and reason). */
  eventSuffix?: string
}

export type RefundEscrowResult =
  | {
      ok: true
      invoice: Awaited<ReturnType<typeof prisma.invoices.findFirst>>
      refund: Awaited<ReturnType<typeof prisma.invoice_escrow_refunds.findFirst>>
      idempotent: boolean
      full: boolean
      phase: string
    }
  | { ok: false; message: string }

function releasedPoolCrypto(invoice: {
  platform_crypto_amount: number | null
  beneficiary_crypto_amount: number | null
}): string {
  return new Big(String(invoice.platform_crypto_amount ?? 0))
    .plus(String(invoice.beneficiary_crypto_amount ?? 0))
    .toString()
}

async function sumPhaseRefunds(
  db: TxClient | typeof prisma,
  params: {
    storeId: number
    invoiceId: number
    phase: string
  }
): Promise<string> {
  const rows = await db.invoice_escrow_refunds.findMany({
    where: {
      store_id: params.storeId,
      invoice_id: params.invoiceId,
      phase: params.phase,
      status: 1,
    },
    select: { crypto_amount: true },
  })
  return rows
    .reduce((acc, row) => acc.plus(String(row.crypto_amount || 0)), new Big(0))
    .toString()
}

/** Refund from Held (pre-release) or optionally post-release (treasury → buyer payout). */
export async function refundInvoiceEscrow(input: RefundEscrowInput): Promise<RefundEscrowResult> {
  let refundForceApproval = false
  const refundId = String(input.refundId || '').trim()
  if (!refundId || refundId.length > 128) {
    return { ok: false, message: 'Invalid refund_id' }
  }

  const existingRefund = await prisma.invoice_escrow_refunds.findFirst({
    where: {
      store_id: input.storeId,
      refund_id: refundId,
      status: 1,
    },
  })
  if (existingRefund) {
    if (Number(existingRefund.order_id) !== Number(input.orderId)) {
      return { ok: false, message: 'refund_id already used for another invoice' }
    }
    const invoice = await prisma.invoices.findFirst({
      where: { id: existingRefund.invoice_id, status: 1 },
    })
    const decimals = resolveInvoiceTokenDecimals(
      invoice?.crypto || 'USDT',
      invoice?.chain_id || 0,
      invoice?.network || 2
    )
    const phase = String(existingRefund.phase || REFUND_PHASE.Held)
    let full = false
    if (phase === REFUND_PHASE.PostRelease && invoice) {
      const pool = releasedPoolCrypto(invoice)
      const refunded = await sumPhaseRefunds(prisma, {
        storeId: input.storeId,
        invoiceId: invoice.id,
        phase: REFUND_PHASE.PostRelease,
      })
      full = new Big(remainingEscrowCryptoAmount(pool, refunded, decimals)).lte(0)
    } else {
      full = isFullEscrowRefund(
        invoice?.crypto_amount,
        invoice?.refunded_crypto_amount,
        decimals
      )
    }
    return {
      ok: true,
      invoice,
      refund: existingRefund,
      idempotent: true,
      full,
      phase,
    }
  }

  const preview = await prisma.invoices.findFirst({
    where: {
      store_id: input.storeId,
      order_id: input.orderId,
      status: 1,
    },
  })
  if (!preview) {
    return { ok: false, message: 'Invoice not found' }
  }

  const previewReleased = preview.escrow_status === ESCROW_STATUS.Released
  if (previewReleased && !input.allowPostRelease) {
    return {
      ok: false,
      message:
        'Released escrow cannot be refunded via this endpoint without allow_post_release=1 (see post-release refund policy)',
    }
  }
  if (preview.escrow_status === ESCROW_STATUS.Refunded) {
    return { ok: false, message: 'Invoice escrow already fully refunded' }
  }
  if (!previewReleased && preview.escrow_status !== ESCROW_STATUS.Held) {
    return { ok: false, message: 'Invoice escrow is not held' }
  }

  const ownerId = Number(preview.user_id)
  if (!ownerId) {
    return { ok: false, message: 'Invoice has no owner' }
  }

  const settings = await getOrCreateEscrowSettings(preview.store_id, ownerId)
  if (isEscrowPayoutsPaused(settings) && input.createPayout === true) {
    return { ok: false, message: 'Escrow payouts are paused for this store (emergency pause)' }
  }

  const previewPhase = previewReleased ? REFUND_PHASE.PostRelease : REFUND_PHASE.Held
  const createPayout =
    previewPhase === REFUND_PHASE.PostRelease ? input.createPayout !== false : input.createPayout === true
  const refundAddress = String(input.refundAddress || '').trim()

  if (createPayout) {
    if (!refundAddress) {
      return {
        ok: false,
        message:
          previewPhase === REFUND_PHASE.PostRelease
            ? 'refund_address required for post-release refund payout'
            : 'refund_address required when create_payout is true',
      }
    }
    const ok = await WEB3.checkAddress(
      preview.network === 1,
      preview.chain_id as CHAINS,
      refundAddress
    )
    if (!ok) {
      return { ok: false, message: 'Invalid refund_address' }
    }
    const refundScreen = payoutScreeningGate(
      await screenStoreAddress({
        network: preview.network,
        chainId: preview.chain_id,
        address: refundAddress,
      })
    )
    if (refundScreen.reject) {
      return { ok: false, message: refundScreen.reject }
    }
    refundForceApproval = refundScreen.forceApproval
  } else if (previewPhase === REFUND_PHASE.PostRelease) {
    return {
      ok: false,
      message:
        'Post-release refunds require create_payout=1 (treasury → buyer EscrowRefund payout)',
    }
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await lockInvoiceRow(tx, preview.id)
      if (!locked) {
        return { ok: false as const, message: 'Invoice not found' }
      }

      const racedRefund = await tx.invoice_escrow_refunds.findFirst({
        where: {
          store_id: input.storeId,
          refund_id: refundId,
          status: 1,
        },
      })
      if (racedRefund) {
        const invoice = await tx.invoices.findFirst({
          where: { id: racedRefund.invoice_id, status: 1 },
        })
        return {
          ok: true as const,
          invoice,
          refund: racedRefund,
          idempotent: true,
          full: invoice?.escrow_status === ESCROW_STATUS.Refunded,
          phase: String(racedRefund.phase || REFUND_PHASE.Held),
        }
      }

      const invoice = await tx.invoices.findFirst({
        where: { id: preview.id, status: 1 },
      })
      if (!invoice) {
        return { ok: false as const, message: 'Invoice not found' }
      }

      const isReleased = invoice.escrow_status === ESCROW_STATUS.Released
      if (isReleased && !input.allowPostRelease) {
        return {
          ok: false as const,
          message:
            'Released escrow cannot be refunded via this endpoint without allow_post_release=1 (see post-release refund policy)',
        }
      }
      if (invoice.escrow_status === ESCROW_STATUS.Refunded) {
        return { ok: false as const, message: 'Invoice escrow already fully refunded' }
      }
      if (!isReleased && invoice.escrow_status !== ESCROW_STATUS.Held) {
        return { ok: false as const, message: 'Invoice escrow is not held' }
      }

      const phase = isReleased ? REFUND_PHASE.PostRelease : REFUND_PHASE.Held
      const decimals = resolveInvoiceTokenDecimals(
        invoice.crypto,
        invoice.chain_id,
        invoice.network
      )

      let remaining: string
      if (phase === REFUND_PHASE.PostRelease) {
        const pool = releasedPoolCrypto(invoice)
        if (!new Big(pool).gt(0)) {
          return {
            ok: false as const,
            message: 'Released escrow has no recorded split amounts to refund against',
          }
        }
        const already = await sumPhaseRefunds(tx, {
          storeId: input.storeId,
          invoiceId: invoice.id,
          phase: REFUND_PHASE.PostRelease,
        })
        remaining = remainingEscrowCryptoAmount(pool, already, decimals)
      } else {
        remaining = remainingEscrowCryptoAmount(
          invoice.crypto_amount,
          invoice.refunded_crypto_amount,
          decimals
        )
      }

      if (new Big(remaining).lte(0)) {
        return {
          ok: false as const,
          message:
            phase === REFUND_PHASE.PostRelease
              ? 'No remaining post-release amount to refund'
              : 'No remaining escrow amount to refund',
        }
      }

      let refundCrypto: string
      if (input.cryptoAmount != null && String(input.cryptoAmount).trim() !== '') {
        refundCrypto = RoundToTokenDecimals(input.cryptoAmount, decimals, 'halfUp')
        if (!new Big(refundCrypto).gt(0)) {
          return { ok: false as const, message: 'crypto_amount must be > 0' }
        }
        if (new Big(refundCrypto).gt(remaining)) {
          return {
            ok: false as const,
            message:
              phase === REFUND_PHASE.PostRelease
                ? 'crypto_amount exceeds remaining post-release refund capacity'
                : 'crypto_amount exceeds remaining escrow amount',
          }
        }
      } else {
        refundCrypto = remaining
      }

      const alreadyForAfter =
        phase === REFUND_PHASE.PostRelease
          ? await sumPhaseRefunds(tx, {
              storeId: input.storeId,
              invoiceId: invoice.id,
              phase: REFUND_PHASE.PostRelease,
            })
          : String(invoice.refunded_crypto_amount ?? 0)
      const remainingAfter = remainingEscrowCryptoAmount(
        phase === REFUND_PHASE.PostRelease
          ? releasedPoolCrypto(invoice)
          : invoice.crypto_amount,
        new Big(alreadyForAfter).plus(refundCrypto).toString(),
        decimals
      )
      const full = new Big(remainingAfter).lte(0)

      let fiatAmount: number
      if (input.amount != null && String(input.amount).trim() !== '') {
        fiatAmount = Number(Number(input.amount).toFixed(2))
        if (!(fiatAmount > 0)) {
          return { ok: false as const, message: 'amount must be > 0' }
        }
      } else {
        const totalCrypto =
          phase === REFUND_PHASE.PostRelease
            ? new Big(releasedPoolCrypto(invoice))
            : new Big(String(invoice.crypto_amount ?? 0))
        const share = totalCrypto.gt(0)
          ? new Big(refundCrypto).div(totalCrypto).times(invoice.amount)
          : new Big(0)
        fiatAmount = Number(share.toFixed(2))
      }

      const lockedCreatePayout =
        phase === REFUND_PHASE.PostRelease ? input.createPayout !== false : input.createPayout === true
      let refundPayoutId: bigint | number | null = null
      if (lockedCreatePayout) {
        const payoutId = GenerateOrderIDByTime()
        const payout = await tx.payouts.create({
          data: {
            user_id: ownerId,
            store_id: invoice.store_id,
            chain_id: invoice.chain_id,
            network: invoice.network,
            payout_id: payoutId,
            external_payment_id: Number(invoice.order_id),
            address: refundAddress,
            source_type: PAYOUT_SOURCE_TYPE.EscrowRefund,
            currency: invoice.currency,
            amount: fiatAmount,
            crypto: invoice.crypto,
            crypto_amount: Number(refundCrypto),
            payout_status: refundForceApproval
              ? PAYOUT_STATUS.AwaitingApproval
              : PAYOUT_STATUS.AwaitingPayment,
            status: 1,
          },
        })
        refundPayoutId = payout.payout_id
      }

      const refundRow = await tx.invoice_escrow_refunds.create({
        data: {
          store_id: input.storeId,
          invoice_id: invoice.id,
          order_id: invoice.order_id,
          refund_id: refundId,
          crypto_amount: refundCrypto,
          amount: fiatAmount,
          refund_address: refundAddress || null,
          payout_id: refundPayoutId != null ? BigInt(refundPayoutId) : null,
          phase,
          status: 1,
        },
      })

      if (phase === REFUND_PHASE.Held) {
        const nextRefunded = RoundToTokenDecimals(
          new Big(String(invoice.refunded_crypto_amount ?? 0)).plus(refundCrypto).toString(),
          decimals,
          'halfUp'
        )
        const updated = await tx.invoices.updateMany({
          where: {
            id: invoice.id,
            escrow_status: ESCROW_STATUS.Held,
            status: 1,
          },
          data: {
            refunded_crypto_amount: Number(nextRefunded),
            refund_payout_id: refundPayoutId != null ? BigInt(refundPayoutId) : invoice.refund_payout_id,
            ...(full
              ? {
                  escrow_status: ESCROW_STATUS.Refunded,
                  refunded_at: new Date(),
                }
              : {}),
          },
        })
        if (updated.count === 0) {
          throw new Error('Could not refund escrow')
        }
      } else {
        await tx.invoices.updateMany({
          where: { id: invoice.id, escrow_status: ESCROW_STATUS.Released, status: 1 },
          data: {
            refund_payout_id:
              refundPayoutId != null ? BigInt(refundPayoutId) : invoice.refund_payout_id,
            refunded_at: full ? new Date() : invoice.refunded_at,
          },
        })

        const shouldCancel =
          full && input.cancelUnpaidSplitPayouts !== false && invoice.order_id != null
        if (shouldCancel) {
          const unpaidSplits = await tx.payouts.findMany({
            where: {
              store_id: input.storeId,
              external_payment_id: invoice.order_id,
              status: 1,
              source_type: {
                in: [PAYOUT_SOURCE_TYPE.EscrowPlatform, PAYOUT_SOURCE_TYPE.EscrowBeneficiary],
              },
              payout_status: {
                in: [PAYOUT_STATUS.AwaitingPayment, PAYOUT_STATUS.AwaitingApproval],
              },
            },
            select: { payout_id: true },
          })
          await tx.payouts.updateMany({
            where: {
              store_id: input.storeId,
              external_payment_id: invoice.order_id,
              status: 1,
              source_type: {
                in: [PAYOUT_SOURCE_TYPE.EscrowPlatform, PAYOUT_SOURCE_TYPE.EscrowBeneficiary],
              },
              payout_status: {
                in: [PAYOUT_STATUS.AwaitingPayment, PAYOUT_STATUS.AwaitingApproval],
              },
            },
            data: {
              payout_status: PAYOUT_STATUS.Cancelled,
            },
          })
          await closeOpenPayoutProposals(
            tx,
            unpaidSplits.map((row) => row.payout_id)
          )
        }

        await tx.invoice_events.create({
          data: {
            invoice_id: invoice.id,
            order_id: invoice.order_id,
            message: full
              ? `Post-release refund ${refundId} (full ${refundCrypto}); unpaid split payouts cancelled when pending${input.eventSuffix || ''}`
              : `Post-release refund ${refundId} (${refundCrypto})${input.eventSuffix || ''}`,
            status: 1,
          },
        })
      }

      const finalInvoice = await tx.invoices.findFirst({ where: { id: invoice.id, status: 1 } })
      return {
        ok: true as const,
        invoice: finalInvoice,
        refund: refundRow,
        idempotent: false,
        full,
        phase,
      }
    }, LOCKED_TX_OPTIONS)
  } catch (e: unknown) {
    const raced = await prisma.invoice_escrow_refunds.findFirst({
      where: { store_id: input.storeId, refund_id: refundId, status: 1 },
    })
    if (raced) {
      const again = await prisma.invoices.findFirst({ where: { id: preview.id, status: 1 } })
      return {
        ok: true,
        invoice: again,
        refund: raced,
        idempotent: true,
        full: again?.escrow_status === ESCROW_STATUS.Refunded,
        phase: String(raced.phase || REFUND_PHASE.Held),
      }
    }
    throw e
  }
}
