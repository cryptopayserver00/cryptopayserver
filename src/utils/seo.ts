import { SITE_URL } from '@/packages/constants/general'

/** Shared page SEO payload — reuse for checkout pages and future merchant intro pages. */
export type PageSeo = {
  title: string
  description: string
  image: string
  canonicalPath: string
  noIndex: boolean
  jsonLd?: Record<string, unknown> | null
}

/** Strip `undefined` so Next.js getServerSideProps can serialize the object. */
export function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

/**
 * Resolve the public origin for absolute canonical / OG URLs.
 * Order: explicit SITE_URL env → request Host (SSR) → window → marketing default.
 */
export function getSiteOrigin(req?: {
  headers?: Record<string, string | string[] | undefined>
}): string {
  if (SITE_URL) return SITE_URL

  if (req?.headers) {
    const forwardedProto = req.headers['x-forwarded-proto']
    const proto = (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)
      ?.split(',')[0]
      ?.trim()
    const forwardedHost = req.headers['x-forwarded-host']
    const hostHeader =
      (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost) || req.headers.host
    const hostRaw = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader
    const host = hostRaw?.split(',')[0]?.trim()
    if (host) return `${proto || 'https'}://${host}`
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin
  }

  return 'https://cryptopayserver.online'
}

export function toAbsoluteUrl(pathOrUrl: string, origin = getSiteOrigin()): string {
  if (!pathOrUrl) return origin
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) return pathOrUrl
  return `${origin}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`
}

/** Paths that should never be indexed (auth shells + private payment checkout). */
export const NOINDEX_ROUTE_PATHS = new Set([
  '/login',
  '/register',
  '/forgot-password',
  '/invoices/[id]',
  '/payment-requests/[id]',
  '/pull-payments/[id]',
  '/receipts',
  '/receipts/[id]',
])

export function shouldNoIndexRoute(route?: {
  path?: string
  needLogin?: boolean
} | null): boolean {
  if (!route?.path) return true
  if (route.needLogin) return true
  if (route.path === '/') return false
  // Public merchant promo pages are intentionally indexable.
  if (route.path === '/s/[slug]') return false
  return NOINDEX_ROUTE_PATHS.has(route.path)
}

/** Shell MetaTags must not overwrite SSR Head on these routes. */
export const SSR_META_ROUTE_PATHS = new Set([
  '/',
  '/s/[slug]',
  '/invoices/[id]',
  '/payment-requests/[id]',
  '/pull-payments/[id]',
])
