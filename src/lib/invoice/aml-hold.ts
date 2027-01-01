import { prisma } from '@/lib/prisma'
import { LOCKED_TX_OPTIONS, lockInvoiceHashRow } from '@/lib/db/row-lock'
import { ORDER_STATUS } from '@/packages/constants'
import { screenStoreAddress } from '@/lib/risk/address-screen'
import { settleInvoiceWithHash, type SettleInvoiceHashInput } from '@/lib/invoice/settle-hash'

export const AML_STATUS = {
  None: 'none',
  Clear: 'clear',
  Review: 'review',
  Blocked: 'blocked',
  Unavailable: 'unavailable',
} as const

export function isAmlHoldStatus(status: string | null | undefined): boolean {
  return status === AML_STATUS.Review || status === AML_STATUS.Blocked || status === AML_STATUS.Unavailable
}

export async function settleOrHoldInvoicePayment(input: {
  invoiceId: number
  storeNetwork: number
  storeChainId: number
  hash: string
  fromAddress?: string | null
  toAddress?: string | null
  blockTimestamp?: number | bigint | null
}): Promise<{ settled: boolean; held: boolean; amlStatus: string; reason: string }> {
  const fromAddress = String(input.fromAddress || '').trim()
  if (!fromAddress) {
    const held = await holdInvoicePaymentForAml({
      invoiceId: input.invoiceId,
      hash: input.hash,
      fromAddress: input.fromAddress,
      toAddress: input.toAddress,
      blockTimestamp: input.blockTimestamp,
      amlStatus: AML_STATUS.Unavailable,
      reason: 'Payer address missing',
    })
    return {
      settled: false,
      held: held.count > 0,
      amlStatus: AML_STATUS.Unavailable,
      reason: 'Payer address missing',
    }
  }

  const decision = await screenStoreAddress({
    network: input.storeNetwork,
    chainId: input.storeChainId,
    address: fromAddress,
  })

  if (decision.action === 'allow' || decision.action === 'skipped') {
    const settled = await settleInvoiceWithHash({
      invoiceId: input.invoiceId,
      hash: input.hash,
      fromAddress: input.fromAddress,
      toAddress: input.toAddress,
      blockTimestamp: input.blockTimestamp,
    })
    if (settled.count > 0) {
      await prisma.invoices.updateMany({
        where: { id: input.invoiceId, status: 1 },
        data: {
          aml_status: decision.action === 'skipped' ? AML_STATUS.None : AML_STATUS.Clear,
          aml_reason: null,
          aml_screened_at: new Date(),
        },
      })
    }
    return {
      settled: settled.count > 0,
      held: false,
      amlStatus: decision.action === 'skipped' ? AML_STATUS.None : AML_STATUS.Clear,
      reason: '',
    }
  }

  const amlStatus =
    decision.action === 'block'
      ? AML_STATUS.Blocked
      : decision.action === 'unavailable'
        ? AML_STATUS.Unavailable
        : AML_STATUS.Review

  const held = await holdInvoicePaymentForAml({
    invoiceId: input.invoiceId,
    hash: input.hash,
    fromAddress: input.fromAddress,
    toAddress: input.toAddress,
    blockTimestamp: input.blockTimestamp,
    amlStatus,
    reason: decision.reason,
  })

  return {
    settled: false,
    held: held.count > 0,
    amlStatus,
    reason: decision.reason,
  }
}

async function holdInvoicePaymentForAml(
  input: SettleInvoiceHashInput & { amlStatus: string; reason: string }
): Promise<{ count: number }> {
  const hash = String(input.hash || '').trim()
  if (!hash) return { count: 0 }

  return prisma.$transaction(async (tx) => {
    await lockInvoiceHashRow(tx, hash)
    const sameInvoice = await tx.invoices.findFirst({
      where: { hash, status: 1 },
      select: { id: true },
    })
    if (sameInvoice) return { count: 0 }

    return tx.invoices.updateMany({
      data: {
        hash,
        from_address: input.fromAddress ?? undefined,
        to_address: input.toAddress ?? undefined,
        block_timestamp:
          input.blockTimestamp == null ? undefined : BigInt(input.blockTimestamp),
        aml_status: input.amlStatus,
        aml_reason: input.reason.slice(0, 512),
        aml_screened_at: new Date(),
      },
      where: {
        id: input.invoiceId,
        order_status: ORDER_STATUS.Processing,
        status: 1,
        OR: [{ hash: null }, { hash: '' }],
      },
    })
  }, LOCKED_TX_OPTIONS)
}

export async function approveHeldInvoicePayment(invoiceId: number): Promise<{ ok: boolean; message: string }> {
  const invoice = await prisma.invoices.findFirst({
    where: { id: invoiceId, status: 1 },
  })
  if (!invoice) return { ok: false, message: 'Invoice not found' }
  if (invoice.aml_status === AML_STATUS.Blocked) {
    return { ok: false, message: 'Blocked payments cannot be settled' }
  }
  if (!isAmlHoldStatus(invoice.aml_status)) {
    return { ok: false, message: 'Invoice is not waiting for AML review' }
  }
  if (!invoice.hash) return { ok: false, message: 'Held payment hash is missing' }

  const settled = await prisma.invoices.updateMany({
    data: {
      order_status: ORDER_STATUS.Settled,
      paid: 1,
      aml_status: AML_STATUS.Clear,
      aml_reason: null,
      aml_screened_at: new Date(),
    },
    where: {
      id: invoice.id,
      order_status: ORDER_STATUS.Processing,
      status: 1,
      hash: invoice.hash,
    },
  })
  if (settled.count === 0) return { ok: false, message: 'Could not settle held invoice' }
  return { ok: true, message: '' }
}

export async function rejectHeldInvoicePayment(invoiceId: number): Promise<{ ok: boolean; message: string }> {
  const invoice = await prisma.invoices.findFirst({
    where: { id: invoiceId, status: 1 },
  })
  if (!invoice) return { ok: false, message: 'Invoice not found' }
  if (!isAmlHoldStatus(invoice.aml_status)) {
    return { ok: false, message: 'Invoice is not waiting for AML review' }
  }
  await prisma.invoices.updateMany({
    data: {
      order_status: ORDER_STATUS.Invalid,
      aml_reason: invoice.aml_reason || 'Rejected by platform AML review',
      aml_screened_at: new Date(),
    },
    where: { id: invoice.id, status: 1, order_status: ORDER_STATUS.Processing },
  })
  return { ok: true, message: '' }
}
