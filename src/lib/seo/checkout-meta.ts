import { prisma } from '@/lib/prisma'
import { verifyPublicResource } from '@/lib/security/public-token'
import { sanitizeStoreLogoUrl } from '@/lib/security/safe-url'
import { APP_DESCRIPTION, APP_NAME } from '@/packages/constants'
import { formatInvoiceFiatAmount } from '@/utils/invoice-format'
import type { PageSeo } from '@/utils/seo'
import { getSiteOrigin, toAbsoluteUrl } from '@/utils/seo'

const DEFAULT_IMAGE = '/og-default.jpg'

function moneyLabel(amount: unknown, currency: unknown): string {
  const cur = String(currency || '').trim()
  if (amount == null || amount === '') return cur ? `0 ${cur}` : ''
  const amt = formatInvoiceFiatAmount(String(amount))
  if (amt && cur) return `${amt} ${cur}`
  return amt || ''
}

function fallbackSeo(canonicalPath: string, title: string, origin: string): PageSeo {
  return {
    title,
    description: APP_DESCRIPTION,
    image: toAbsoluteUrl(DEFAULT_IMAGE, origin),
    canonicalPath,
    noIndex: true,
    jsonLd: null,
  }
}

/**
 * Build SEO props for a public invoice checkout link.
 * Requires a valid `?t=` access token — otherwise returns a generic noindex fallback.
 */
export async function loadInvoiceSeo(opts: {
  id: string
  accessToken: string
  origin?: string
}): Promise<PageSeo> {
  const origin = opts.origin || getSiteOrigin()
  const canonicalPath = `/invoices/${opts.id}`
  const fallback = fallbackSeo(canonicalPath, 'Invoice', origin)

  const orderId = Number(opts.id)
  if (!orderId || !verifyPublicResource('invoice', orderId, opts.accessToken)) {
    return fallback
  }

  try {
    const invoice = await prisma.invoices.findFirst({
      where: { order_id: orderId, status: 1 },
      select: {
        order_id: true,
        amount: true,
        currency: true,
        description: true,
        order_status: true,
        store_id: true,
      },
    })
    if (!invoice) return fallback

    const store = await prisma.stores.findFirst({
      where: { id: invoice.store_id, status: 1 },
      select: { name: true, logo_url: true },
    })
    if (!store) return fallback

    const money = moneyLabel(invoice.amount, invoice.currency)
    const storeName = store.name || APP_NAME
    const title = money ? `Pay ${money} — ${storeName}` : `Invoice — ${storeName}`
    const description =
      (typeof invoice.description === 'string' && invoice.description.trim()) ||
      `${storeName} invoice${money ? ` for ${money}` : ''}. Status: ${invoice.order_status || 'pending'}.`
    const logo = sanitizeStoreLogoUrl(store.logo_url)

    return {
      title,
      description: description.slice(0, 160),
      image: logo ? toAbsoluteUrl(logo, origin) : fallback.image,
      canonicalPath,
      noIndex: true,
      jsonLd: null,
    }
  } catch (e) {
    console.error('[seo] loadInvoiceSeo', e)
    return fallback
  }
}

export async function loadPaymentRequestSeo(opts: {
  id: string
  accessToken: string
  origin?: string
}): Promise<PageSeo> {
  const origin = opts.origin || getSiteOrigin()
  const canonicalPath = `/payment-requests/${opts.id}`
  const fallback = fallbackSeo(canonicalPath, 'Payment request', origin)

  const paymentRequestId = Number(opts.id)
  if (
    !paymentRequestId ||
    !verifyPublicResource('payment_request', paymentRequestId, opts.accessToken)
  ) {
    return fallback
  }

  try {
    const pr = await prisma.payment_requests.findFirst({
      where: { payment_request_id: paymentRequestId, status: 1 },
      select: {
        title: true,
        amount: true,
        currency: true,
        memo: true,
        payment_request_status: true,
        store_id: true,
      },
    })
    if (!pr) return fallback

    const store = await prisma.stores.findFirst({
      where: { id: pr.store_id, status: 1 },
      select: { name: true, logo_url: true },
    })
    if (!store) return fallback

    const money = moneyLabel(pr.amount, pr.currency)
    const storeName = store.name || APP_NAME
    const label = (pr.title || 'Payment request').trim()
    const title = money ? `${label}: ${money} — ${storeName}` : `${label} — ${storeName}`
    const description =
      (typeof pr.memo === 'string' && pr.memo.trim()) ||
      `${storeName} payment request${money ? ` for ${money}` : ''}.`
    const logo = sanitizeStoreLogoUrl(store.logo_url)

    return {
      title,
      description: description.slice(0, 160),
      image: logo ? toAbsoluteUrl(logo, origin) : fallback.image,
      canonicalPath,
      noIndex: true,
      jsonLd: null,
    }
  } catch (e) {
    console.error('[seo] loadPaymentRequestSeo', e)
    return fallback
  }
}

export async function loadPullPaymentSeo(opts: {
  id: string
  accessToken: string
  origin?: string
}): Promise<PageSeo> {
  const origin = opts.origin || getSiteOrigin()
  const canonicalPath = `/pull-payments/${opts.id}`
  const fallback = fallbackSeo(canonicalPath, 'Pull payment', origin)

  const pullPaymentId = Number(opts.id)
  if (!pullPaymentId || !verifyPublicResource('pull_payment', pullPaymentId, opts.accessToken)) {
    return fallback
  }

  try {
    const pp = await prisma.pull_payments.findFirst({
      where: { pull_payment_id: pullPaymentId, status: 1 },
      select: {
        name: true,
        amount: true,
        currency: true,
        description: true,
        pull_payment_status: true,
        store_id: true,
      },
    })
    if (!pp) return fallback

    const store = await prisma.stores.findFirst({
      where: { id: pp.store_id, status: 1 },
      select: { name: true, logo_url: true },
    })
    if (!store) return fallback

    const money = moneyLabel(pp.amount, pp.currency)
    const storeName = store.name || APP_NAME
    const label = (pp.name || 'Pull payment').trim()
    const title = money ? `${label}: ${money} — ${storeName}` : `${label} — ${storeName}`
    const description =
      (typeof pp.description === 'string' && pp.description.trim()) ||
      `${storeName} pull payment${money ? ` for ${money}` : ''}.`
    const logo = sanitizeStoreLogoUrl(store.logo_url)

    return {
      title,
      description: description.slice(0, 160),
      image: logo ? toAbsoluteUrl(logo, origin) : fallback.image,
      canonicalPath,
      noIndex: true,
      jsonLd: null,
    }
  } catch (e) {
    console.error('[seo] loadPullPaymentSeo', e)
    return fallback
  }
}

/** Marketing homepage SEO + JSON-LD (SoftwareApplication). */
export function buildHomeSeo(origin?: string): PageSeo {
  const site = origin || getSiteOrigin()
  return {
    title: APP_NAME,
    description: APP_DESCRIPTION,
    image: toAbsoluteUrl(DEFAULT_IMAGE, site),
    canonicalPath: '/',
    noIndex: false,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: APP_NAME,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      description: APP_DESCRIPTION,
      url: site,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    },
  }
}
