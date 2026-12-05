import { prisma } from '@/lib/prisma'
import { buildDepositSalt } from '@/lib/create2/address'

/**
 * CREATE2 salt = keccak256(storeId, orderId). order_id is already globally unique;
 * this extra check guards against accidental salt reuse if formulas change.
 */
export async function assertDepositSaltAvailable(params: {
  storeId: number
  orderId: number | bigint
  excludeInvoiceId?: number
}): Promise<{ ok: true; salt: string } | { ok: false; message: string; salt: string }> {
  const salt = buildDepositSalt(params.storeId, params.orderId)
  const clash = await prisma.invoices.findFirst({
    where: {
      deposit_salt: salt,
      status: 1,
      ...(params.excludeInvoiceId ? { NOT: { id: params.excludeInvoiceId } } : {}),
    },
    select: { id: true, order_id: true, store_id: true },
  })
  if (clash) {
    return {
      ok: false,
      salt,
      message: `deposit_salt collision with invoice order_id=${clash.order_id} (store ${clash.store_id})`,
    }
  }
  return { ok: true, salt }
}
