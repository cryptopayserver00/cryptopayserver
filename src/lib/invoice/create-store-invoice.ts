import {
  DEPOSIT_MODE,
  EMAIL_RULE_TRIGGER,
  ESCROW_STATUS,
  INVOICE_SOURCE_TYPE,
  NOTIFICATION_SETTING_ID,
  NOTIFICATION_TYPE,
  ORDER_STATUS,
} from '@/packages/constants'
import { prisma } from '@/lib/prisma'
import { createStoreNotification } from '@/lib/notifications/notify'
import { deliverEmailRules, invoiceEmailVars } from '@/lib/email/deliver-rules'
import { getOrCreateEscrowSettings } from '@/lib/escrow/settings'
import { resolveInvoiceDepositAddress } from '@/lib/create2/resolve-deposit'
import { assertDepositSaltAvailable } from '@/lib/escrow/salt'
import {
  resolveInvoiceCryptoDecimals,
  resolveAndValidateInvoicePrice,
} from '@/lib/security/invoice-price'
import { signPublicResource } from '@/lib/security/public-token'
import { checkChainSweepEnabled } from '@/packages/web3/sweep_status'
import { CRYPTOPRICE } from '@/packages/web3/crypto_price'
import { COINGECKO_IDS } from '@/packages/constants'
import { COINS } from '@/packages/constants/blockchain'
import {
  BigDiv,
  BigIsPositive,
  FormatCryptoAmount,
  GenerateOrderIDByTime,
  RoundToTokenDecimals,
} from '@/utils/number'
import { formatInvoiceFiatAmount } from '@/utils/invoice-format'
import { SITE_URL } from '@/packages/constants/general'
import Big from 'big.js'

export type CreateStoreInvoiceInput = {
  userId: number
  storeId: number
  chainId: number
  network: number
  amount: number | string
  currency: string
  crypto: string
  description?: string
  buyerEmail?: string
  metadata?: Record<string, unknown> | string | null
  notificationEmail?: string
  sourceType?: string
  externalPaymentId?: number | bigint
  /** Platform billing invoices can pin a receive address and skip per-invoice deposits. */
  destinationAddress?: string
}

export type CreateStoreInvoiceResult =
  | {
      ok: true
      orderId: bigint
      accessToken: string
      checkoutUrl: string
      invoiceId: number
      amount: number
      currency: string
      crypto: string
      cryptoAmount: number
      rate: number
    }
  | { ok: false; message: string }

function appBaseUrl(): string {
  return (
    SITE_URL ||
    String(process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || '')
      .trim()
      .replace(/\/$/, '')
  )
}

/** Server-trusted price resolution (no client rate). */
export async function resolveTrustedInvoicePrice(params: {
  crypto: string
  currency: string
  amount: number | string
  chainId: number
  network: number
  priceSource?: string | null
}): Promise<
  | { ok: true; rate: string; cryptoAmount: string }
  | { ok: false; message: string }
> {
  const { crypto, currency, amount, chainId, network, priceSource } = params
  if (!BigIsPositive(amount)) return { ok: false, message: 'Invalid amount' }

  const geckoId = COINGECKO_IDS[crypto as COINS]
  if (!geckoId) return { ok: false, message: 'Unsupported crypto' }

  const vs = String(currency).toLowerCase()
  let market: any
  try {
    market = await CRYPTOPRICE.getCryptoPrice(geckoId, vs, priceSource)
  } catch {
    return { ok: false, message: 'Unable to fetch market rate' }
  }

  const marketRateRaw = market?.[geckoId]?.[vs]
  if (!BigIsPositive(marketRateRaw ?? 0)) {
    return { ok: false, message: 'Unable to fetch market rate' }
  }

  try {
    const decimals = resolveInvoiceCryptoDecimals({ crypto, chainId, network })
    const marketRate = new Big(String(marketRateRaw))
    const expectedCrypto = new Big(BigDiv(String(amount), marketRate.toString()))
    const expectedRounded = RoundToTokenDecimals(expectedCrypto.toString(), decimals, 'up')
    return {
      ok: true,
      rate: FormatCryptoAmount(marketRate.toString(), 12),
      cryptoAmount: expectedRounded,
    }
  } catch {
    return { ok: false, message: 'Unable to price invoice' }
  }
}

/**
 * Create a store invoice from trusted server-side callers (Shopify, Pay Button, POS, Crowdfund).
 */
export async function createStoreInvoice(
  input: CreateStoreInvoiceInput
): Promise<CreateStoreInvoiceResult> {
  const {
    userId,
    storeId,
    chainId,
    network,
    currency,
    crypto,
    description,
    buyerEmail,
    notificationEmail,
  } = input

  const sweep = await checkChainSweepEnabled(chainId, network)
  if (!sweep.ok) {
    return { ok: false, message: sweep.message || 'Blockchain payment monitoring is not enabled' }
  }

  const storeRow = await prisma.stores.findFirst({
    where: { id: storeId, status: 1 },
    select: { price_source: true },
  })
  if (!storeRow) return { ok: false, message: 'Store unavailable' }

  const trusted = await resolveTrustedInvoicePrice({
    crypto,
    currency,
    amount: input.amount,
    chainId,
    network,
    priceSource: storeRow.price_source,
  })
  if (!trusted.ok) return trusted

  // Re-validate via shared helper using server-computed values as "client" inputs.
  const priced = await resolveAndValidateInvoicePrice({
    crypto,
    currency,
    amount: input.amount,
    clientRate: trusted.rate,
    clientCryptoAmount: trusted.cryptoAmount,
    chainId,
    network,
    priceSource: storeRow.price_source,
  })
  if (!priced.ok) return { ok: false, message: priced.message }

  const amount = Number(formatInvoiceFiatAmount(input.amount, 2))
  const rate = Number(priced.rate)
  const crypto_amount = Number(priced.cryptoAmount)

  const payment_setting = await prisma.payment_settings.findFirst({
    where: {
      user_id: userId,
      store_id: storeId,
      chain_id: chainId,
      network,
      status: 1,
    },
    select: {
      current_used_address_id: true,
      payment_expire: true,
    },
  })
  if (!payment_setting) return { ok: false, message: 'Invalid payment setting' }

  const pinnedAddress = String(input.destinationAddress || '').trim()
  const address = pinnedAddress
    ? { address: pinnedAddress }
    : await prisma.addresses.findFirst({
        where: {
          id: payment_setting.current_used_address_id,
          user_id: userId,
          status: 1,
        },
        select: { address: true },
      })
  if (!address) return { ok: false, message: 'Invalid address' }

  const orderIdNum = GenerateOrderIDByTime()
  const orderId = BigInt(orderIdNum)
  const now = new Date()
  const expirationDate = new Date(now.setMinutes(now.getMinutes() + payment_setting.payment_expire))
  const sourceType = input.sourceType || INVOICE_SOURCE_TYPE.Invoice

  const escrowSettings = await getOrCreateEscrowSettings(storeId, userId)
  const deposit = pinnedAddress
    ? {
        depositMode: DEPOSIT_MODE.Fixed,
        destinationAddress: pinnedAddress,
        destinationTag: null as number | null,
        depositSalt: null as string | null,
        depositFactory: null as string | null,
        depositDeployed: 2,
        fellBackToFixed: false,
      }
    : await resolveInvoiceDepositAddress({
        userId,
        storeId,
        orderId: orderIdNum,
        chainId,
        network,
        escrowSettings,
        fixedAddress: { address: address.address },
      })
  if (deposit.depositSalt) {
    const saltOk = await assertDepositSaltAvailable({ storeId, orderId: orderIdNum })
    if (!saltOk.ok) return { ok: false, message: saltOk.message }
  }

  const metadata =
    typeof input.metadata === 'string'
      ? input.metadata
      : input.metadata
        ? JSON.stringify(input.metadata)
        : null

  const invoice = await prisma.invoices.create({
    data: {
      user_id: userId,
      store_id: storeId,
      chain_id: chainId,
      network,
      order_id: orderId,
      source_type: sourceType,
      amount,
      crypto,
      crypto_amount,
      currency,
      rate,
      description: description || null,
      buyer_email: buyerEmail || null,
      destination_address: deposit.destinationAddress,
      destination_tag: deposit.destinationTag,
      deposit_mode: deposit.depositMode,
      deposit_salt: deposit.depositSalt,
      deposit_factory: deposit.depositFactory,
      deposit_deployed: deposit.depositDeployed,
      escrow_status: ESCROW_STATUS.None,
      paid: 2,
      metadata,
      notification_email: notificationEmail || buyerEmail || null,
      order_status: ORDER_STATUS.Processing,
      expiration_at: expirationDate,
      external_payment_id: input.externalPaymentId ? BigInt(input.externalPaymentId) : BigInt(0),
      status: 1,
    },
  })

  await prisma.invoice_events.createMany({
    data: [
      {
        invoice_id: invoice.id,
        order_id: orderId,
        message: 'Creation of invoice starting',
        status: 1,
      },
      {
        invoice_id: invoice.id,
        order_id: orderId,
        message: `Invoice created via ${sourceType}`,
        status: 1,
      },
    ],
  })

  await createStoreNotification({
    userId,
    storeId,
    network,
    settingId: NOTIFICATION_SETTING_ID.INVOICE_CREATED,
    label: NOTIFICATION_TYPE.Invoice,
    message: `Invoice #${orderId} created (${amount} ${currency}).`,
    url: `/payments/invoices/${orderId}`,
  })

  await deliverEmailRules({
    storeId,
    trigger: EMAIL_RULE_TRIGGER.INVOICE_CREATED,
    vars: invoiceEmailVars(invoice),
    buyerEmail: invoice.buyer_email || invoice.notification_email,
  })

  const accessToken = signPublicResource('invoice', orderId)
  const base = appBaseUrl()
  const checkoutUrl = base
    ? `${base}/invoices/${orderId}?t=${encodeURIComponent(accessToken)}`
    : `/invoices/${orderId}?t=${encodeURIComponent(accessToken)}`

  return {
    ok: true,
    orderId,
    accessToken,
    checkoutUrl,
    invoiceId: invoice.id,
    amount,
    currency,
    crypto,
    cryptoAmount: crypto_amount,
    rate,
  }
}

/** Pick first usable payment setting for a store (prefers configured defaults). */
export async function resolveDefaultPaymentMethod(params: {
  userId: number
  storeId: number
  network: number
  preferredChainId?: number | null
  preferredCrypto?: string | null
}): Promise<{ chainId: number; crypto: string } | null> {
  const { userId, storeId, network, preferredChainId, preferredCrypto } = params

  const settings = await prisma.payment_settings.findMany({
    where: {
      user_id: userId,
      store_id: storeId,
      network,
      status: 1,
      current_used_address_id: { gt: 0 },
    },
    select: { chain_id: true },
    orderBy: { id: 'asc' },
  })
  if (!settings.length) return null

  const chainId =
    preferredChainId && settings.some((s) => s.chain_id === preferredChainId)
      ? preferredChainId
      : settings[0].chain_id

  // Default crypto symbol by chain — BTC for Bitcoin, otherwise first coin name from setting context.
  // Callers should pass preferredCrypto when known.
  // Prefer caller-provided crypto; otherwise map common CPS chain ids.
  let crypto = String(preferredCrypto || '').trim()
  if (!crypto) {
    if (chainId === 1) crypto = 'BTC' // CHAINS.BITCOIN
    else if (chainId === 5) crypto = 'ETH' // CHAINS.ETHEREUM
    else return null
  }

  return { chainId, crypto }
}
