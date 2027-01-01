import { prisma } from '@/lib/prisma'
import { LOCKED_TX_OPTIONS, lockInvoiceHashRow } from '@/lib/db/row-lock'
import { ORDER_STATUS } from '@/packages/constants'

export type SettleInvoiceHashInput = {
  invoiceId: number
  hash: string
  fromAddress?: string | null
  toAddress?: string | null
  blockTimestamp?: number | bigint | null
}

function isUniqueHashConflict(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
  )
}

/**
 * Settle one processing invoice with a chain hash.
 * The hash row lock is released only when this transaction commits, so a
 * concurrent scan cannot observe a missing hash and settle a second invoice.
 */
export async function settleInvoiceWithHash(
  input: SettleInvoiceHashInput
): Promise<{ count: number }> {
  const hash = String(input.hash || '').trim()
  if (!hash) return { count: 0 }

  try {
    return await prisma.$transaction(async (tx) => {
      await lockInvoiceHashRow(tx, hash)

      const sameInvoice = await tx.invoices.findFirst({
        where: {
          hash,
          status: 1,
        },
        select: { id: true },
      })
      if (sameInvoice) {
        return { count: 0 }
      }

      return await tx.invoices.updateMany({
        data: {
          hash,
          from_address: input.fromAddress ?? undefined,
          to_address: input.toAddress ?? undefined,
          order_status: ORDER_STATUS.Settled,
          block_timestamp:
            input.blockTimestamp == null ? undefined : BigInt(input.blockTimestamp),
          paid: 1,
        },
        where: {
          id: input.invoiceId,
          order_status: ORDER_STATUS.Processing,
          status: 1,
          OR: [{ hash: null }, { hash: '' }],
        },
      })
    }, LOCKED_TX_OPTIONS)
  } catch (error) {
    if (isUniqueHashConflict(error)) {
      return { count: 0 }
    }
    throw error
  }
}
