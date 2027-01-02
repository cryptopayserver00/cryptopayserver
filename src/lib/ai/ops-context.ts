import { prisma } from '@/lib/prisma'
import { ORDER_STATUS, PAYOUT_STATUS } from '@/packages/constants'
import { BLOCKSCAN } from '@/packages/web3/block_scan'
import { getRedisClient } from '@/lib/redis'
import { extractOrderIds } from './context'
import { maskEmail, redactSensitiveText } from './redact'

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null
}

async function loadInvoiceSnapshots(orderIds: string[], storeId?: number) {
  if (!orderIds.length) return []
  const invoices = await prisma.invoices.findMany({
    where: {
      status: 1,
      order_id: { in: orderIds.map((id) => BigInt(id)) },
      ...(storeId ? { store_id: storeId } : {}),
    },
    take: 8,
    select: {
      store_id: true,
      order_id: true,
      order_status: true,
      escrow_status: true,
      crypto: true,
      crypto_amount: true,
      amount: true,
      currency: true,
      paid: true,
      chain_id: true,
      network: true,
      aml_status: true,
      aml_reason: true,
      expiration_at: true,
      created_at: true,
    },
  })
  return invoices.map((item) => ({
    storeId: item.store_id,
    orderId: item.order_id.toString(),
    orderStatus: item.order_status,
    escrowStatus: item.escrow_status,
    crypto: item.crypto,
    cryptoAmount: item.crypto_amount,
    fiatAmount: item.amount,
    currency: item.currency,
    paid: item.paid,
    chainId: item.chain_id,
    network: item.network === 1 ? 'mainnet' : 'testnet',
    amlStatus: item.aml_status,
    amlReason: item.aml_reason,
    expirationAt: iso(item.expiration_at),
    createdAt: iso(item.created_at),
  }))
}

export async function buildSupportDraftContext(conversationId: number): Promise<{
  summary: string
  storeId: number
  resourceId: string
}> {
  const conversation = await prisma.support_conversations.findFirst({
    where: { id: conversationId, status: 1 },
  })
  if (!conversation) throw new Error('Conversation not found')

  const messages = await prisma.support_messages.findMany({
    where: { conversation_id: conversationId, status: 1 },
    orderBy: { id: 'asc' },
    take: 30,
    select: { sender: true, body: true, created_at: true },
  })
  const blob = messages.map((item) => item.body).join('\n')
  const orderIds = extractOrderIds(blob)
  const invoices = await loadInvoiceSnapshots(orderIds)

  return {
    storeId: invoices[0]?.storeId || 0,
    resourceId: String(conversationId),
    summary: JSON.stringify({
      conversation: {
        id: conversation.id,
        visitorName: conversation.visitor_name,
        visitorEmail: maskEmail(conversation.visitor_email),
        userId: conversation.user_id,
        pageUrl: conversation.page_url,
        status: conversation.conversation_status,
      },
      messages: messages.map((item) => ({
        sender: item.sender,
        at: iso(item.created_at),
        body: redactSensitiveText(item.body, 500),
      })),
      invoices,
      boundaries: [
        'Draft a support reply only',
        'Do not promise fund release, refunds, or payouts',
        'A human must review and send the reply',
      ],
    }),
  }
}

export async function buildRiskHoldContext(invoiceId: number): Promise<{
  summary: string
  storeId: number
  resourceId: string
}> {
  const invoice = await prisma.invoices.findFirst({
    where: { id: invoiceId, status: 1 },
  })
  if (!invoice) throw new Error('Invoice not found')

  const related = invoice.from_address
    ? await prisma.invoices.findMany({
        where: {
          status: 1,
          from_address: invoice.from_address,
          id: { not: invoice.id },
        },
        orderBy: { id: 'desc' },
        take: 8,
        select: {
          store_id: true,
          order_id: true,
          order_status: true,
          aml_status: true,
          crypto: true,
          crypto_amount: true,
          created_at: true,
        },
      })
    : []

  return {
    storeId: invoice.store_id,
    resourceId: String(invoice.id),
    summary: JSON.stringify({
      hold: {
        invoiceId: invoice.id,
        storeId: invoice.store_id,
        orderId: invoice.order_id.toString(),
        orderStatus: invoice.order_status,
        escrowStatus: invoice.escrow_status,
        chainId: invoice.chain_id,
        network: invoice.network === 1 ? 'mainnet' : 'testnet',
        crypto: invoice.crypto,
        cryptoAmount: invoice.crypto_amount,
        hash: invoice.hash,
        fromAddress: invoice.from_address,
        toAddress: invoice.to_address,
        amlStatus: invoice.aml_status,
        amlReason: invoice.aml_reason,
        screenedAt: iso(invoice.aml_screened_at),
      },
      relatedFromSamePayer: related.map((item) => ({
        storeId: item.store_id,
        orderId: item.order_id.toString(),
        orderStatus: item.order_status,
        amlStatus: item.aml_status,
        crypto: item.crypto,
        cryptoAmount: item.crypto_amount,
        createdAt: iso(item.created_at),
      })),
      boundaries: [
        'Suggest allow or reject with reasons',
        'Do not change the hold; an admin must click Allow or Reject',
      ],
    }),
  }
}

export async function buildReportSummaryContext(params: {
  storeId: number
  network: number
  startMs: number
  endMs: number
  status?: string
}): Promise<{ summary: string; resourceId: string }> {
  const startDate = new Date(params.startMs)
  const endDate = new Date(params.endMs)
  const invoices = await prisma.invoices.findMany({
    where: {
      store_id: params.storeId,
      network: params.network,
      status: 1,
      created_at: { gte: startDate, lte: endDate },
      ...(params.status && params.status !== 'All' && params.status !== 'All Status'
        ? { source_type: params.status }
        : {}),
    },
    select: {
      order_status: true,
      escrow_status: true,
      chain_id: true,
      amount: true,
      currency: true,
      crypto: true,
      paid: true,
      aml_status: true,
    },
    take: 2000,
  })

  const byStatus: Record<string, number> = {}
  const byChain: Record<string, number> = {}
  const byEscrow: Record<string, number> = {}
  let fiatTotal = 0
  let paidCount = 0
  let amlHolds = 0
  for (const item of invoices) {
    byStatus[item.order_status] = (byStatus[item.order_status] || 0) + 1
    byChain[String(item.chain_id)] = (byChain[String(item.chain_id)] || 0) + 1
    byEscrow[item.escrow_status] = (byEscrow[item.escrow_status] || 0) + 1
    fiatTotal += Number(item.amount) || 0
    if (item.order_status === ORDER_STATUS.Settled) paidCount += 1
    if (item.aml_status && item.aml_status !== 'none' && item.aml_status !== 'clear') amlHolds += 1
  }

  const payouts = await prisma.payouts.findMany({
    where: {
      store_id: params.storeId,
      network: params.network,
      status: 1,
      created_at: { gte: startDate, lte: endDate },
    },
    select: { payout_status: true },
    take: 2000,
  })
  const payoutByStatus: Record<string, number> = {}
  for (const item of payouts) {
    payoutByStatus[item.payout_status] = (payoutByStatus[item.payout_status] || 0) + 1
  }

  return {
    resourceId: `${params.startMs}-${params.endMs}`,
    summary: JSON.stringify({
      range: { start: startDate.toISOString(), end: endDate.toISOString(), network: params.network },
      invoiceCount: invoices.length,
      settledCount: paidCount,
      fiatTotal,
      byStatus,
      byChain,
      byEscrow,
      amlHolds,
      payoutCount: payouts.length,
      payoutByStatus,
      unfinishedPayouts:
        (payoutByStatus[PAYOUT_STATUS.AwaitingApproval] || 0) +
        (payoutByStatus[PAYOUT_STATUS.AwaitingPayment] || 0) +
        (payoutByStatus[PAYOUT_STATUS.InProgress] || 0),
    }),
  }
}

export async function buildTroubleshootContext(storeId: number): Promise<{
  summary: string
  resourceId: string
}> {
  let database: 'up' | 'down' = 'down'
  try {
    await prisma.$queryRaw`SELECT 1`
    database = 'up'
  } catch {
    database = 'down'
  }

  let redis: 'up' | 'down' | 'skipped' = 'skipped'
  if ((process.env.REDIS_URL || '').trim()) {
    try {
      const client = await getRedisClient()
      redis = client ? 'up' : 'down'
    } catch {
      redis = 'down'
    }
  }

  const [failedWebhooks, pendingWebhooks, recentInvoices] = await Promise.all([
    prisma.webhook_deliveries.findMany({
      where: { store_id: storeId, status: 1, delivery_status: 'failed' },
      orderBy: { id: 'desc' },
      take: 8,
      select: {
        event: true,
        attempts: true,
        last_error: true,
        created_at: true,
      },
    }),
    prisma.webhook_deliveries.count({
      where: { store_id: storeId, status: 1, delivery_status: 'pending' },
    }),
    prisma.invoices.count({
      where: { store_id: storeId, status: 1, order_status: ORDER_STATUS.Processing },
    }),
  ])

  return {
    resourceId: String(storeId),
    summary: JSON.stringify({
      health: {
        database,
        redis,
        blockscan: BLOCKSCAN.isConfigured ? 'configured' : 'skipped',
        smtp: process.env.SMTP_HOST ? 'configured' : 'unset',
        scheduleWorker: process.env.ENABLE_SCHEDULE_WORKER === 'true' ? 'enabled' : 'unset_or_disabled',
      },
      store: {
        processingInvoices: recentInvoices,
        pendingWebhooks,
        failedWebhooks: failedWebhooks.map((item) => ({
          event: item.event,
          attempts: item.attempts,
          lastError: redactSensitiveText(item.last_error || '', 200),
          createdAt: iso(item.created_at),
        })),
      },
      docsHint: 'Use CryptoPayServer troubleshooting docs: worker, Blockscan, SMTP, webhooks.',
    }),
  }
}
