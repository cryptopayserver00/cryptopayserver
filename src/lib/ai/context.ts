import { prisma } from '@/lib/prisma'
import { maskEmail, parseAndRedactJson, redactSensitiveText } from './redact'

export function extractOrderIdFromQuestion(question: string): string {
  const match = String(question || '').match(/\b(\d{10,20})\b/)
  return match?.[1] || ''
}

export function extractOrderIds(text: string, limit = 5): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  for (const match of String(text || '').matchAll(/\b(\d{10,20})\b/g)) {
    const id = match[1]
    if (seen.has(id)) continue
    seen.add(id)
    ids.push(id)
    if (ids.length >= limit) break
  }
  return ids
}

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null
}

export async function buildStoreOpsContext(params: {
  storeId: number
  orderId?: string
}): Promise<{ summary: string; resourceType: string | null; resourceId: string | null }> {
  const store = await prisma.stores.findFirst({
    where: { id: params.storeId, status: 1 },
    select: { id: true, name: true, currency: true },
  })

  const orderIdRaw = String(params.orderId || '').trim()
  if (orderIdRaw) {
    let orderId: bigint
    try {
      orderId = BigInt(orderIdRaw)
    } catch {
      return {
        summary: JSON.stringify({
          store: store ? { id: store.id, name: store.name, currency: store.currency } : null,
          invoice: null,
          note: 'Invalid order id',
        }),
        resourceType: 'invoice',
        resourceId: orderIdRaw,
      }
    }

    const invoice = await prisma.invoices.findFirst({
      where: { store_id: params.storeId, order_id: orderId, status: 1 },
    })
    if (!invoice) {
      return {
        summary: JSON.stringify({
          store: store ? { id: store.id, name: store.name, currency: store.currency } : null,
          invoice: null,
          note: 'Invoice not found in this store',
        }),
        resourceType: 'invoice',
        resourceId: orderIdRaw,
      }
    }

    const [events, decisions, webhooks] = await Promise.all([
      prisma.invoice_events.findMany({
        where: { invoice_id: invoice.id, status: 1 },
        orderBy: { id: 'asc' },
        take: 30,
        select: { message: true, created_at: true },
      }),
      prisma.escrow_decisions.findMany({
        where: { invoice_id: invoice.id, store_id: params.storeId, status: 1 },
        orderBy: { id: 'asc' },
        take: 10,
        select: {
          decision_type: true,
          phase: true,
          actor_type: true,
          actor_role: true,
          reason: true,
          decided_at: true,
          receipt_id: true,
        },
      }),
      prisma.webhook_deliveries.findMany({
        where: {
          store_id: params.storeId,
          status: 1,
          payload: { contains: orderIdRaw },
        },
        orderBy: { id: 'desc' },
        take: 8,
        select: {
          event: true,
          delivery_status: true,
          attempts: true,
          last_error: true,
          delivered_at: true,
          created_at: true,
        },
      }),
    ])

    const payload = {
      store: store ? { id: store.id, name: store.name, currency: store.currency } : null,
      invoice: {
        orderId: invoice.order_id.toString(),
        orderStatus: invoice.order_status,
        escrowStatus: invoice.escrow_status,
        chainId: invoice.chain_id,
        network: invoice.network === 1 ? 'mainnet' : 'testnet',
        currency: invoice.currency,
        fiatAmount: invoice.amount,
        crypto: invoice.crypto,
        cryptoAmount: invoice.crypto_amount,
        paid: invoice.paid,
        paymentMethod: invoice.payment_method,
        depositMode: invoice.deposit_mode,
        depositDeployed: invoice.deposit_deployed === 1,
        destinationAddress: invoice.destination_address,
        destinationTag: invoice.destination_tag,
        fromAddress: invoice.from_address,
        toAddress: invoice.to_address,
        hash: invoice.hash,
        amlStatus: invoice.aml_status,
        amlReason: invoice.aml_reason,
        buyerEmail: maskEmail(invoice.buyer_email),
        description: redactSensitiveText(invoice.description || '', 240),
        createdAt: iso(invoice.created_at),
        expirationAt: iso(invoice.expiration_at),
        heldAt: iso(invoice.held_at),
        releasedAt: iso(invoice.released_at),
        refundedAt: iso(invoice.refunded_at),
        platformFeeBps: invoice.platform_fee_bps,
        platformCryptoAmount: invoice.platform_crypto_amount,
        beneficiaryCryptoAmount: invoice.beneficiary_crypto_amount,
        refundedCryptoAmount: invoice.refunded_crypto_amount,
        beneficiaryAddress: invoice.beneficiary_address,
        metadata: parseAndRedactJson(invoice.metadata),
      },
      events: events.map((item) => ({
        at: iso(item.created_at),
        message: redactSensitiveText(item.message, 240),
      })),
      escrowDecisions: decisions.map((item) => ({
        type: item.decision_type,
        phase: item.phase,
        actorType: item.actor_type,
        actorRole: item.actor_role,
        reason: redactSensitiveText(item.reason || '', 200),
        decidedAt: iso(item.decided_at),
        receiptId: item.receipt_id,
      })),
      webhooks: webhooks.map((item) => ({
        event: item.event,
        deliveryStatus: item.delivery_status,
        attempts: item.attempts,
        lastError: redactSensitiveText(item.last_error || '', 200),
        deliveredAt: iso(item.delivered_at),
        createdAt: iso(item.created_at),
      })),
      boundaries: [
        'Read-only operations assistant',
        'Cannot sign, send, sweep, release, refund, or change settings',
        'Do not request mnemonics, private keys, or wallet passwords',
      ],
    }

    return {
      summary: JSON.stringify(payload),
      resourceType: 'invoice',
      resourceId: orderIdRaw,
    }
  }

  const recent = await prisma.invoices.findMany({
    where: { store_id: params.storeId, status: 1 },
    orderBy: { id: 'desc' },
    take: 12,
    select: {
      order_id: true,
      order_status: true,
      escrow_status: true,
      crypto: true,
      crypto_amount: true,
      amount: true,
      currency: true,
      aml_status: true,
      created_at: true,
    },
  })

  return {
    summary: JSON.stringify({
      store: store ? { id: store.id, name: store.name, currency: store.currency } : null,
      recentInvoices: recent.map((item) => ({
        orderId: item.order_id.toString(),
        orderStatus: item.order_status,
        escrowStatus: item.escrow_status,
        crypto: item.crypto,
        cryptoAmount: item.crypto_amount,
        fiatAmount: item.amount,
        currency: item.currency,
        amlStatus: item.aml_status,
        createdAt: iso(item.created_at),
      })),
      hint: 'Ask about a specific order id for invoice and escrow detail.',
    }),
    resourceType: 'store',
    resourceId: String(params.storeId),
  }
}
