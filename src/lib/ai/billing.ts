import { prisma } from '@/lib/prisma'
import { createStoreInvoice, resolveDefaultPaymentMethod } from '@/lib/invoice/create-store-invoice'
import { WEB3 } from '@/packages/web3'
import { CHAINS, ETHEREUM_CATEGORY_CHAINS } from '@/packages/constants/blockchain/chain'
import { AI_FLAG, AI_PLAN_NONE } from './constants'
import { getAiPaidPlan, type AiPaidPlan } from './plans'
import { getOrCreatePlatformAiSettings, getOrCreateStoreAiSettings } from './settings'
import {
  resolveAiBillingConfig,
  type BillingConfig,
} from './billing-config'

export type { BillingConfig } from './billing-config'
export { resolveAiBillingConfig }

export async function loadAiBillingConfig(): Promise<BillingConfig> {
  const row = await getOrCreatePlatformAiSettings()
  return resolveAiBillingConfig(row)
}

export async function isAiBillingEnabled(): Promise<boolean> {
  return (await loadAiBillingConfig()).enabled
}

function addressDbChainId(chainId: number): number {
  return ETHEREUM_CATEGORY_CHAINS.includes(chainId as CHAINS) ? CHAINS.ETHEREUM : chainId
}

export async function resolveBillingPaymentAddress(config: BillingConfig): Promise<string> {
  if (config.address) return config.address
  if (!config.enabled) return ''
  const store = await prisma.stores.findFirst({
    where: { id: config.storeId, status: 1 },
    select: { user_id: true },
  })
  if (!store) return ''
  const setting = await prisma.payment_settings.findFirst({
    where: {
      store_id: config.storeId,
      chain_id: config.chainId,
      network: config.network,
      status: 1,
      current_used_address_id: { gt: 0 },
    },
    select: { current_used_address_id: true },
  })
  if (!setting) return ''
  const address = await prisma.addresses.findFirst({
    where: { id: setting.current_used_address_id, user_id: store.user_id, status: 1 },
    select: { address: true },
  })
  return address?.address || ''
}

export async function listBillingStoreAddresses(params: {
  storeId: number
  chainId: number
  network: number
}): Promise<string[]> {
  const store = await prisma.stores.findFirst({
    where: { id: params.storeId, status: 1 },
    select: { user_id: true },
  })
  if (!store) return []
  const rows = await prisma.addresses.findMany({
    where: {
      user_id: store.user_id,
      chain_id: addressDbChainId(params.chainId),
      network: params.network,
      status: 1,
    },
    select: { address: true },
    orderBy: { id: 'asc' },
    take: 20,
  })
  return [...new Set(rows.map((row) => row.address).filter(Boolean))]
}

export async function assertBillingAddress(params: {
  chainId: number
  network: number
  address: string
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const address = String(params.address || '').trim()
  if (!address) return { ok: false, message: 'Payment address is required' }
  const valid = await WEB3.checkAddress(params.network === 1, params.chainId as CHAINS, address)
  if (!valid) return { ok: false, message: 'Invalid payment address for the selected chain' }
  return { ok: true }
}

export async function loadActiveAiSubscription(storeId: number) {
  const row = await prisma.platform_ai_subscriptions.findFirst({
    where: { store_id: storeId, status: 1 },
  })
  if (!row) return null
  if (row.expires_at && row.expires_at.getTime() <= Date.now()) return null
  return row
}

export async function activateAiSubscription(params: {
  storeId: number
  buyerUserId: number
  plan: AiPaidPlan
  source: 'paid' | 'complimentary'
  orderId?: string | null
  days?: number | null
}) {
  const store = await prisma.stores.findFirst({
    where: { id: params.storeId, status: 1 },
    select: { id: true, user_id: true },
  })
  if (!store) throw new Error('Store not found')

  const now = new Date()
  const existing = await prisma.platform_ai_subscriptions.findFirst({
    where: { store_id: store.id },
  })
  const base =
    existing?.expires_at && existing.expires_at.getTime() > now.getTime()
      ? existing.expires_at
      : now
  const days = params.days === null ? null : params.days ?? params.plan.days
  const expiresAt =
    days == null ? null : new Date(base.getTime() + days * 24 * 60 * 60 * 1000)

  const data = {
    buyer_user_id: params.buyerUserId,
    plan_code: params.plan.code,
    source: params.source,
    monthly_request_limit: params.plan.monthlyRequestLimit,
    monthly_token_limit: params.plan.monthlyTokenLimit,
    starts_at: existing?.starts_at || now,
    expires_at: expiresAt,
    last_order_id: params.orderId || existing?.last_order_id || null,
    status: 1,
  }

  const subscription = existing
    ? await prisma.platform_ai_subscriptions.update({
        where: { id: existing.id },
        data,
      })
    : await prisma.platform_ai_subscriptions.create({
        data: { store_id: store.id, ...data },
      })

  const ai = await getOrCreateStoreAiSettings(store.id, store.user_id)
  await prisma.store_ai_settings.update({
    where: { id: ai.id },
    data: {
      platform_granted: AI_FLAG.On,
      plan_code: params.plan.code,
      monthly_request_limit: params.plan.monthlyRequestLimit,
      monthly_token_limit: params.plan.monthlyTokenLimit,
    },
  })

  return subscription
}

export async function settleAiPlanPurchase(invoice: {
  id: number
  store_id: number
  order_id: bigint
  metadata: string | null
}): Promise<void> {
  const billing = await loadAiBillingConfig()
  if (!billing.enabled || invoice.store_id !== billing.storeId) return

  let meta: Record<string, unknown> = {}
  try {
    meta = invoice.metadata ? (JSON.parse(invoice.metadata) as Record<string, unknown>) : {}
  } catch {
    return
  }
  if (meta.cps_billing !== 'ai_plan') return

  const plan = getAiPaidPlan(meta.plan_code)
  const buyerStoreId = Number(meta.buyer_store_id)
  const buyerUserId = Number(meta.buyer_user_id)
  if (!plan || !buyerStoreId || !buyerUserId) return

  const orderId = invoice.order_id.toString()
  const purchase = await prisma.platform_ai_purchases.findFirst({
    where: { order_id: orderId, status: 1 },
  })
  if (purchase?.purchase_status === 'paid') return

  await activateAiSubscription({
    storeId: buyerStoreId,
    buyerUserId,
    plan,
    source: 'paid',
    orderId,
  })

  if (purchase) {
    await prisma.platform_ai_purchases.update({
      where: { id: purchase.id },
      data: { purchase_status: 'paid' },
    })
  }
}

export async function createAiPlanInvoice(params: {
  buyerUserId: number
  buyerStoreId: number
  buyerEmail?: string | null
  planCode: string
}) {
  const billing = await loadAiBillingConfig()
  if (!billing.enabled) {
    return { ok: false as const, message: 'AI billing is not configured' }
  }
  const plan = getAiPaidPlan(params.planCode)
  if (!plan) return { ok: false as const, message: 'Unknown AI plan' }

  const billingStore = await prisma.stores.findFirst({
    where: { id: billing.storeId, status: 1 },
    select: { id: true, user_id: true, name: true },
  })
  if (!billingStore) {
    return { ok: false as const, message: 'Platform billing store was not found' }
  }

  const buyerStore = await prisma.stores.findFirst({
    where: { id: params.buyerStoreId, status: 1 },
    select: { id: true, name: true, user_id: true },
  })
  if (!buyerStore) return { ok: false as const, message: 'Buyer store was not found' }

  let chainId = billing.chainId
  let crypto = billing.crypto
  const preferred = await prisma.payment_settings.findFirst({
    where: {
      store_id: billingStore.id,
      chain_id: chainId,
      network: billing.network,
      status: 1,
      ...(billing.address ? {} : { current_used_address_id: { gt: 0 } }),
    },
    select: { id: true },
  })
  if (!preferred) {
    if (billing.source === 'database' || billing.address) {
      return { ok: false as const, message: 'Platform billing store has no payment method for the selected chain' }
    }
    const fallback = await resolveDefaultPaymentMethod({
      userId: billingStore.user_id,
      storeId: billingStore.id,
      network: billing.network,
      preferredChainId: billing.chainId,
      preferredCrypto: billing.crypto,
    })
    if (!fallback) {
      return { ok: false as const, message: 'Platform billing store has no payment method' }
    }
    chainId = fallback.chainId
    crypto = fallback.crypto
  }

  const destinationAddress = await resolveBillingPaymentAddress({
    ...billing,
    chainId,
    crypto,
  })
  if (!destinationAddress) {
    return { ok: false as const, message: 'Platform billing payment address is not set' }
  }
  const addressCheck = await assertBillingAddress({
    chainId,
    network: billing.network,
    address: destinationAddress,
  })
  if (!addressCheck.ok) return addressCheck

  const created = await createStoreInvoice({
    userId: billingStore.user_id,
    storeId: billingStore.id,
    chainId,
    network: billing.network,
    amount: plan.usd,
    currency: billing.currency,
    crypto,
    description: `CryptoPayServer AI ${plan.code} · store #${buyerStore.id} ${buyerStore.name}`,
    buyerEmail: params.buyerEmail || undefined,
    destinationAddress,
    metadata: {
      cps_billing: 'ai_plan',
      plan_code: plan.code,
      buyer_store_id: buyerStore.id,
      buyer_user_id: params.buyerUserId,
      days: plan.days,
    },
  })
  if (!created.ok) return created

  await prisma.platform_ai_purchases.create({
    data: {
      billing_store_id: billingStore.id,
      buyer_store_id: buyerStore.id,
      buyer_user_id: params.buyerUserId,
      plan_code: plan.code,
      amount: plan.usd,
      currency: billing.currency,
      order_id: created.orderId.toString(),
      invoice_id: created.invoiceId,
      purchase_status: 'pending',
      status: 1,
    },
  })

  return {
    ok: true as const,
    plan,
    orderId: created.orderId.toString(),
    checkoutUrl: created.checkoutUrl,
    accessToken: created.accessToken,
    amount: created.amount,
    currency: created.currency,
    crypto: created.crypto,
    cryptoAmount: created.cryptoAmount,
  }
}

export async function deactivateAiSubscription(storeId: number) {
  const existing = await prisma.platform_ai_subscriptions.findFirst({
    where: { store_id: storeId },
  })
  if (existing) {
    await prisma.platform_ai_subscriptions.update({
      where: { id: existing.id },
      data: { status: 2, expires_at: new Date() },
    })
  }
}

export function serializeAiSubscription(
  row: Awaited<ReturnType<typeof loadActiveAiSubscription>>
) {
  if (!row) {
    return {
      active: false,
      planCode: AI_PLAN_NONE,
      source: null,
      expiresAt: null,
      monthlyRequestLimit: 0,
      monthlyTokenLimit: 0,
    }
  }
  return {
    active: true,
    planCode: row.plan_code,
    source: row.source,
    expiresAt: row.expires_at ? row.expires_at.toISOString() : null,
    monthlyRequestLimit: row.monthly_request_limit,
    monthlyTokenLimit: row.monthly_token_limit,
  }
}
