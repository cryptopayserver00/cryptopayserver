import { prisma } from '@/lib/prisma'
import { createStoreInvoice } from '@/lib/invoice/create-store-invoice'
import { writeOperationLog } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'
import { CHAINS, CHAINNAMES } from '@/packages/constants/blockchain/chain'
import type { ApiKeyContext } from '@/lib/auth'
import { agentCanCreateInvoice, agentCanViewInvoices } from './permissions'
import { serializeAgentInvoice } from './serialize'

export type AgentToolResult =
  | { ok: true; data: unknown }
  | { ok: false; message: string; status?: number }

const INVOICE_SELECT = {
  store_id: true,
  chain_id: true,
  network: true,
  order_id: true,
  currency: true,
  amount: true,
  crypto: true,
  crypto_amount: true,
  rate: true,
  description: true,
  buyer_email: true,
  order_status: true,
  paid: true,
  metadata: true,
  destination_address: true,
  destination_tag: true,
  expiration_at: true,
  created_at: true,
  escrow_status: true,
  hash: true,
} as const

function chainName(chainId: number): string {
  const key = (Object.keys(CHAINS) as Array<keyof typeof CHAINS>).find(
    (name) => Number.isNaN(Number(name)) && CHAINS[name] === chainId
  )
  if (!key) return `chain-${chainId}`
  return CHAINNAMES[key as keyof typeof CHAINNAMES] || String(key)
}

export async function runAgentTool(
  ctx: ApiKeyContext,
  name: string,
  args: Record<string, unknown>,
  req?: Parameters<typeof writeOperationLog>[0]['req']
): Promise<AgentToolResult> {
  if (name === 'get_store') {
    if (!agentCanViewInvoices(ctx.permissions) && !agentCanCreateInvoice(ctx.permissions)) {
      return { ok: false, message: 'API key lacks invoice permission', status: 403 }
    }
    const store = await prisma.stores.findFirst({
      where: { id: ctx.storeId, status: 1 },
      select: { id: true, name: true, slug: true, currency: true },
    })
    if (!store) return { ok: false, message: 'Store not found' }
    const settings = await prisma.payment_settings.findMany({
      where: {
        store_id: ctx.storeId,
        status: 1,
        current_used_address_id: { gt: 0 },
      },
      select: { chain_id: true, network: true, payment_expire: true },
      orderBy: [{ network: 'asc' }, { chain_id: 'asc' }],
    })
    return {
      ok: true,
      data: {
        storeId: store.id,
        name: store.name,
        slug: store.slug,
        currency: store.currency,
        paymentMethods: settings.map((item) => ({
          chainId: item.chain_id,
          chain: chainName(item.chain_id),
          network: item.network,
          paymentExpireMinutes: item.payment_expire,
        })),
        forbiddenActions: ['sign', 'send', 'sweep', 'release_escrow', 'refund_escrow', 'export_keys'],
      },
    }
  }

  if (name === 'list_invoices') {
    if (!agentCanViewInvoices(ctx.permissions)) {
      return { ok: false, message: 'API key lacks view-invoice permission', status: 403 }
    }
    const limit = Math.min(50, Math.max(1, Number(args.limit) || 20))
    const network = Number(args.network)
    const orderStatus = String(args.order_status || '').trim()
    const invoices = await prisma.invoices.findMany({
      where: {
        store_id: ctx.storeId,
        status: 1,
        ...(network === 1 || network === 2 ? { network } : {}),
        ...(orderStatus ? { order_status: orderStatus } : {}),
      },
      orderBy: { id: 'desc' },
      take: limit,
      select: INVOICE_SELECT,
    })
    return { ok: true, data: { invoices: invoices.map(serializeAgentInvoice) } }
  }

  if (name === 'get_invoice') {
    if (!agentCanViewInvoices(ctx.permissions)) {
      return { ok: false, message: 'API key lacks view-invoice permission', status: 403 }
    }
    const orderId = String(args.order_id || '').trim()
    if (!/^\d+$/.test(orderId)) return { ok: false, message: 'Invalid order_id' }
    const invoice = await prisma.invoices.findFirst({
      where: { store_id: ctx.storeId, order_id: BigInt(orderId), status: 1 },
      select: INVOICE_SELECT,
    })
    if (!invoice) return { ok: false, message: 'Invoice not found' }
    return { ok: true, data: serializeAgentInvoice(invoice) }
  }

  if (name === 'create_invoice') {
    if (!agentCanCreateInvoice(ctx.permissions)) {
      return { ok: false, message: 'API key lacks create-invoice permission', status: 403 }
    }
    const amount = String(args.amount || '').trim()
    const currency = String(args.currency || '').trim()
    const crypto = String(args.crypto || '').trim()
    const chainId = Number(args.chain_id)
    const network = Number(args.network) === 2 ? 2 : Number(args.network) === 1 ? 1 : 0
    if (!amount || !currency || !crypto || !chainId || !network) {
      return { ok: false, message: 'amount, currency, chain_id, network, and crypto are required' }
    }
    const created = await createStoreInvoice({
      userId: ctx.userId,
      storeId: ctx.storeId,
      chainId,
      network,
      amount,
      currency,
      crypto,
      description: args.description ? String(args.description) : undefined,
      buyerEmail: args.buyer_email ? String(args.buyer_email) : undefined,
      metadata: args.metadata ? String(args.metadata) : { source: 'agent' },
    })
    if (!created.ok) return created

    await writeOperationLog({
      storeId: ctx.storeId,
      actorUserId: ctx.userId,
      action: AUDIT_ACTION.AGENT_INVOICE_CREATE,
      category: AUDIT_CATEGORY.SETTINGS,
      resourceType: 'invoice',
      resourceId: created.orderId.toString(),
      summary: 'Agent or MCP created an invoice',
      metadata: {
        order_id: created.orderId.toString(),
        chain_id: chainId,
        network,
        crypto,
        amount: created.amount,
        currency: created.currency,
        api_key_id: ctx.apiKeyId,
      },
      req: req || null,
    })

    return {
      ok: true,
      data: {
        orderId: created.orderId.toString(),
        checkoutUrl: created.checkoutUrl,
        amount: created.amount,
        currency: created.currency,
        crypto: created.crypto,
        cryptoAmount: created.cryptoAmount,
        rate: created.rate,
      },
    }
  }

  return { ok: false, message: `Unknown tool: ${name}` }
}
