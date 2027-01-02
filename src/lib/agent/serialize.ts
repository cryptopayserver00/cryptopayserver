import { signPublicResource } from '@/lib/security/public-token'
import { SITE_URL } from '@/packages/constants/general'
import {
  formatInvoiceCryptoAmount,
  formatInvoiceFiatAmount,
  resolveInvoiceTokenDecimals,
} from '@/utils/invoice-format'

export type AgentInvoiceRow = {
  store_id: number
  chain_id: number
  network: number
  order_id: bigint
  currency: string
  amount: number
  crypto: string
  crypto_amount: number
  rate: number
  description: string | null
  buyer_email: string | null
  order_status: string
  paid: number | null
  metadata: string | null
  destination_address: string
  destination_tag: number | null
  expiration_at: Date | null
  created_at: Date
  escrow_status: string | null
  hash: string | null
}

function checkoutUrl(orderId: bigint): string {
  const token = signPublicResource('invoice', orderId)
  const path = `/invoices/${orderId.toString()}?t=${encodeURIComponent(token)}`
  return SITE_URL ? `${SITE_URL}${path}` : path
}

export function serializeAgentInvoice(invoice: AgentInvoiceRow) {
  const decimals = resolveInvoiceTokenDecimals(invoice.crypto, invoice.chain_id, invoice.network)
  return {
    storeId: invoice.store_id,
    chainId: invoice.chain_id,
    network: invoice.network,
    orderId: invoice.order_id.toString(),
    currency: invoice.currency,
    amount: formatInvoiceFiatAmount(invoice.amount),
    crypto: invoice.crypto,
    cryptoAmount: formatInvoiceCryptoAmount(invoice.crypto_amount, decimals),
    rate: invoice.rate,
    description: invoice.description,
    buyerEmail: invoice.buyer_email,
    orderStatus: invoice.order_status,
    paid: invoice.paid,
    metadata: invoice.metadata,
    destinationAddress: invoice.destination_address,
    destinationTag: invoice.destination_tag,
    expirationAt: invoice.expiration_at ? invoice.expiration_at.toISOString() : null,
    createdAt: invoice.created_at.toISOString(),
    escrowStatus: invoice.escrow_status,
    hash: invoice.hash,
    checkoutUrl: checkoutUrl(invoice.order_id),
  }
}
