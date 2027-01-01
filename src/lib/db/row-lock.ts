import { createHash } from 'crypto'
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

function invoiceHashLockName(hash: string): string {
  return `cps_ih_${createHash('sha256').update(hash).digest('hex').slice(0, 48)}`
}

/**
 * Serialize settlement of a chain hash. Uses GET_LOCK so two invoices cannot
 * take the same payment even when no row currently owns that hash. Gap locks
 * on a missing hash deadlock when both waiters then write.
 */
export async function acquireInvoiceHashLock(tx: TxClient, hash: string): Promise<boolean> {
  const lockName = invoiceHashLockName(hash)
  const rows = await tx.$queryRaw<Array<{ locked: number | bigint | null }>>`
    SELECT GET_LOCK(${lockName}, 10) AS locked
  `
  return Number(rows[0]?.locked) === 1
}

export async function releaseInvoiceHashLock(tx: TxClient, hash: string): Promise<void> {
  const lockName = invoiceHashLockName(hash)
  await tx.$queryRaw`SELECT RELEASE_LOCK(${lockName})`
}
