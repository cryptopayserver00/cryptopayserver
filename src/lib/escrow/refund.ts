import Big from 'big.js'
import { prisma } from '@/lib/prisma'
import { ESCROW_STATUS, PAYOUT_SOURCE_TYPE, PAYOUT_STATUS } from '@/packages/constants'
import { GenerateOrderIDByTime, RoundToTokenDecimals } from '@/utils/number'
import { resolveInvoiceTokenDecimals } from '@/utils/invoice-format'
import { WEB3 } from '@/packages/web3'
import { CHAINS } from '@/packages/constants/blockchain'
import { isFullEscrowRefund, remainingEscrowCryptoAmount } from './remaining'
import { getOrCreateEscrowSettings, isEscrowPayoutsPaused } from './settings'

export type RefundEscrowInput = {
  storeId: number
  orderId: number
  refundId: string
  /** When omitted, refunds the full remaining held amount. */
  cryptoAmount?: string | number | null
  /** Optional fiat amount for the payout row (defaults to proportional). */
  amount?: string | number | null
  refundAddress?: string | null
  createPayout?: boolean
}

export type RefundEscrowResult =
  | {
      ok: true
      invoice: Awaited<ReturnType<typeof prisma.invoices.findFirst>>
      refund: Awaited<ReturnType<typeof prisma.invoice_escrow_refunds.findFirst>>
      idempotent: boolean
      full: boolean
    }
  | { ok: false; message: string }

/** Refund from Held (pre-release). Supports partial refunds with refund_id idempotency. */
export async function refundInvoiceEscrow(input: RefundEscrowInput): Promise<RefundEscrowResult> {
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
    const full = isFullEscrowRefund(
      invoice?.crypto_amount,
      invoice?.refunded_crypto_amount,
      decimals
    )
    return { ok: true, invoice, refund: existingRefund, idempotent: true, full }
  }

  const invoice = await prisma.invoices.findFirst({
    where: {
      store_id: input.storeId,
      order_id: input.orderId,
      status: 1,
    },
  })
  if (!invoice) {
    return { ok: false, message: 'Invoice not found' }
  }
  if (invoice.escrow_status === ESCROW_STATUS.Released) {
    return { ok: false, message: 'Released escrow cannot be refunded via this endpoint' }
  }
  if (invoice.escrow_status === ESCROW_STATUS.Refunded) {
    return { ok: false, message: 'Invoice escrow already fully refunded' }
  }
  if (invoice.escrow_status !== ESCROW_STATUS.Held) {
    return { ok: false, message: 'Invoice escrow is not held' }
  }

  const ownerId = Number(invoice.user_id)
  if (!ownerId) {
    return { ok: false, message: 'Invoice has no owner' }
  }

  const settings = await getOrCreateEscrowSettings(invoice.store_id, ownerId)
  if (isEscrowPayoutsPaused(settings) && input.createPayout === true) {
    return { ok: false, message: 'Escrow payouts are paused for this store (emergency pause)' }
  }

  const decimals = resolveInvoiceTokenDecimals(
    invoice.crypto,
    invoice.chain_id,
    invoice.network
  )
  const remaining = remainingEscrowCryptoAmount(
    invoice.crypto_amount,
    invoice.refunded_crypto_amount,
    decimals
  )
  if (new Big(remaining).lte(0)) {
    return { ok: false, message: 'No remaining escrow amount to refund' }
  }

  let refundCrypto: string
  if (input.cryptoAmount != null && String(input.cryptoAmount).trim() !== '') {
    refundCrypto = RoundToTokenDecimals(input.cryptoAmount, decimals, 'halfUp')
    if (!new Big(refundCrypto).gt(0)) {
      return { ok: false, message: 'crypto_amount must be > 0' }
    }
    if (new Big(refundCrypto).gt(remaining)) {
      return { ok: false, message: 'crypto_amount exceeds remaining escrow amount' }
    }
  } else {
    refundCrypto = remaining
  }

  const remainingAfter = remainingEscrowCryptoAmount(
    invoice.crypto_amount,
    new Big(String(invoice.refunded_crypto_amount ?? 0)).plus(refundCrypto).toString(),
    decimals
  )
  const full = new Big(remainingAfter).lte(0)

  // Proportional fiat for accounting on the payout row.
  let fiatAmount: number
  if (input.amount != null && String(input.amount).trim() !== '') {
    fiatAmount = Number(Number(input.amount).toFixed(2))
    if (!(fiatAmount > 0)) {
      return { ok: false, message: 'amount must be > 0' }
    }
  } else {
    const totalCrypto = new Big(String(invoice.crypto_amount ?? 0))
    const share = totalCrypto.gt(0)
      ? new Big(refundCrypto).div(totalCrypto).times(invoice.amount)
      : new Big(0)
    fiatAmount = Number(share.toFixed(2))
  }

  const createPayout = input.createPayout === true
  const refundAddress = String(input.refundAddress || '').trim()
  let refundPayoutId: bigint | number | null = null

  if (createPayout) {
    if (!refundAddress) {
      return { ok: false, message: 'refund_address required when create_payout is true' }
    }
    const ok = await WEB3.checkAddress(
      invoice.network === 1,
      invoice.chain_id as CHAINS,
      refundAddress
    )
    if (!ok) {
      return { ok: false, message: 'Invalid refund_address' }
    }

    const payoutId = GenerateOrderIDByTime()
    const payout = await prisma.payouts.create({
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
        payout_status: PAYOUT_STATUS.AwaitingPayment,
        status: 1,
      },
    })
    refundPayoutId = payout.payout_id
  }

  const nextRefunded = RoundToTokenDecimals(
    new Big(String(invoice.refunded_crypto_amount ?? 0)).plus(refundCrypto).toString(),
    decimals,
    'halfUp'
  )

  let refundRow: Awaited<ReturnType<typeof prisma.invoice_escrow_refunds.create>>
  try {
    refundRow = await prisma.invoice_escrow_refunds.create({
      data: {
        store_id: input.storeId,
        invoice_id: invoice.id,
        order_id: invoice.order_id,
        refund_id: refundId,
        crypto_amount: refundCrypto,
        amount: fiatAmount,
        refund_address: refundAddress || null,
        payout_id: refundPayoutId != null ? BigInt(refundPayoutId) : null,
        status: 1,
      },
    })
  } catch (e: unknown) {
    const raced = await prisma.invoice_escrow_refunds.findFirst({
      where: { store_id: input.storeId, refund_id: refundId, status: 1 },
    })
    if (raced) {
      const again = await prisma.invoices.findFirst({ where: { id: invoice.id, status: 1 } })
      return {
        ok: true,
        invoice: again,
        refund: raced,
        idempotent: true,
        full: again?.escrow_status === ESCROW_STATUS.Refunded,
      }
    }
    throw e
  }

  const updated = await prisma.invoices.updateMany({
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
    const again = await prisma.invoices.findFirst({ where: { id: invoice.id, status: 1 } })
    if (again?.escrow_status === ESCROW_STATUS.Refunded) {
      return { ok: true, invoice: again, refund: refundRow, idempotent: true, full: true }
    }
    return { ok: false, message: 'Could not refund escrow' }
  }

  const finalInvoice = await prisma.invoices.findFirst({ where: { id: invoice.id, status: 1 } })
  return { ok: true, invoice: finalInvoice, refund: refundRow, idempotent: false, full }
}
