import type { Prisma } from '@prisma/client'

export type TxClient = Prisma.TransactionClient

/** Interactive transactions that wait on row locks need more than Prisma's 5s default. */
export const LOCKED_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 15_000,
} as const

export async function lockPullPaymentRow(
  tx: TxClient,
  pullPaymentId: number | bigint
): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: number }>>`
    SELECT id FROM pull_payments
    WHERE pull_payment_id = ${BigInt(pullPaymentId)} AND status = 1
    FOR UPDATE
  `
  return rows.length > 0
}

export async function lockInvoiceRow(tx: TxClient, invoiceId: number): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: number }>>`
    SELECT id FROM invoices
    WHERE id = ${invoiceId} AND status = 1
    FOR UPDATE
  `
  return rows.length > 0
}

export async function lockPayoutRow(tx: TxClient, payoutDbId: number): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: number }>>`
    SELECT id FROM payouts
    WHERE id = ${payoutDbId} AND status = 1
    FOR UPDATE
  `
  return rows.length > 0
}

export async function lockPayoutRowByPayoutId(
  tx: TxClient,
  payoutId: number | bigint
): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: number }>>`
    SELECT id FROM payouts
    WHERE payout_id = ${BigInt(payoutId)} AND status = 1
    FOR UPDATE
  `
  return rows.length > 0
}

/**
 * Serialize settlement of a chain hash with a row lock that lasts until COMMIT.
 * GET_LOCK is session-scoped, so releasing it inside the Prisma callback drops
 * the lock before the invoice update is visible to the next waiter.
 * Inserting the hash first avoids gap-lock deadlocks on a missing invoice hash.
 */
export async function lockInvoiceHashRow(tx: TxClient, hash: string): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO invoice_hash_locks (\`hash\`)
    VALUES (${hash})
    ON DUPLICATE KEY UPDATE \`hash\` = \`hash\`
  `
  await tx.$queryRaw`
    SELECT \`hash\` FROM invoice_hash_locks
    WHERE \`hash\` = ${hash}
    FOR UPDATE
  `
}
