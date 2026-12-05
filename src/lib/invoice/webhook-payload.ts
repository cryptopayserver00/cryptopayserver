/** Normalize Prisma BigInt / string / number timestamps to ms number for JSON clients. */
function normalizeTimestampMs(
  ts: string | number | bigint | null | undefined
): number | null {
  if (ts == null || ts === '') return null
  let n = typeof ts === 'bigint' ? Number(ts) : Number(ts)
  if (!Number.isFinite(n) || n <= 0) return null
  if (n < 1e12) n *= 1000
  return Math.trunc(n)
}

/** Invoice fields used when building merchant webhook `data` payloads. */
export type InvoiceWebhookSource = {
  chain_id: number
  network: number
  order_id: number | bigint
  currency: string
  amount: number | string
  crypto: string
  crypto_amount: number | string
  rate: number | string
  from_address?: string | null
  to_address?: string | null
  hash?: string | null
  block_timestamp?: string | number | bigint | null
  order_status: string
  lightning_invoice?: string | null
  lightning_url?: string | null
  destination_address?: string | null
  paid?: number | null
  metadata?: string | null
  deposit_mode?: string | null
  escrow_status?: string | null
  release_id?: string | null
  beneficiary_address?: string | null
  platform_fee_bps?: number | null
  platform_crypto_amount?: number | null
  beneficiary_crypto_amount?: number | null
  platform_payout_id?: number | bigint | null
  beneficiary_payout_id?: number | bigint | null
  refund_payout_id?: number | bigint | null
  refunded_crypto_amount?: number | null
}

/**
 * Stable JSON body for invoice.* webhooks (store hooks + per-invoice notification_url).
 * Keep settled / expired / future events on the same shape so merchant verifiers stay simple.
 */
export function buildInvoiceWebhookData(invoice: InvoiceWebhookSource) {
  return {
    chain_id: invoice.chain_id,
    network: invoice.network,
    order_id: invoice.order_id,
    currency: invoice.currency,
    amount: invoice.amount,
    crypto: invoice.crypto,
    crypto_amount: invoice.crypto_amount,
    rate: invoice.rate,
    from_address: invoice.from_address ? invoice.from_address : undefined,
    to_address: invoice.to_address ? invoice.to_address : undefined,
    hash: invoice.hash ? invoice.hash : undefined,
    block_timestamp: normalizeTimestampMs(invoice.block_timestamp) ?? undefined,
    order_status: invoice.order_status,
    lightning_invoice: invoice.lightning_invoice ? invoice.lightning_invoice : undefined,
    lightning_url: invoice.lightning_url ? invoice.lightning_url : undefined,
    destination_address: invoice.destination_address
      ? invoice.destination_address
      : undefined,
    paid: invoice.paid != null ? invoice.paid : undefined,
    metadata: invoice.metadata ? invoice.metadata : undefined,
    deposit_mode: invoice.deposit_mode ? invoice.deposit_mode : undefined,
    escrow_status: invoice.escrow_status ? invoice.escrow_status : undefined,
    release_id: invoice.release_id ? invoice.release_id : undefined,
    beneficiary_address: invoice.beneficiary_address
      ? invoice.beneficiary_address
      : undefined,
    platform_fee_bps:
      invoice.platform_fee_bps != null ? invoice.platform_fee_bps : undefined,
    platform_crypto_amount:
      invoice.platform_crypto_amount != null
        ? invoice.platform_crypto_amount
        : undefined,
    beneficiary_crypto_amount:
      invoice.beneficiary_crypto_amount != null
        ? invoice.beneficiary_crypto_amount
        : undefined,
    platform_payout_id:
      invoice.platform_payout_id != null ? invoice.platform_payout_id : undefined,
    beneficiary_payout_id:
      invoice.beneficiary_payout_id != null
        ? invoice.beneficiary_payout_id
        : undefined,
    refund_payout_id:
      invoice.refund_payout_id != null ? invoice.refund_payout_id : undefined,
    refunded_crypto_amount:
      invoice.refunded_crypto_amount != null
        ? invoice.refunded_crypto_amount
        : undefined,
  }
}

export const INVOICE_WEBHOOK_EVENT = {
  Settled: 'invoice.settled',
  Expired: 'invoice.expired',
  EscrowHeld: 'escrow.held',
  EscrowReleased: 'escrow.released',
  EscrowRefunded: 'escrow.refunded',
  RefundCompleted: 'refund.completed',
  SplitCompleted: 'split.completed',
  PayoutCompleted: 'payout.completed',
} as const
