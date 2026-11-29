import { loadPublicStoreProfile } from '@/lib/store/public-store'
import { APP_DESCRIPTION, APP_NAME } from '@/packages/constants'
import type { PageSeo } from '@/utils/seo'
import { getSiteOrigin, toAbsoluteUrl } from '@/utils/seo'

const DEFAULT_IMAGE = '/og-default.jpg'

function fallbackSeo(canonicalPath: string, origin: string): PageSeo {
  return {
    title: 'Store',
    description: APP_DESCRIPTION,
    image: toAbsoluteUrl(DEFAULT_IMAGE, origin),
    canonicalPath,
    noIndex: true,
    jsonLd: null,
  }
}

/** SSR SEO for public merchant promotion pages at /s/{slug}. */
export async function loadStoreSeo(opts: {
  slugOrId: string
  origin?: string
}): Promise<{ seo: PageSeo; profileSlug?: string; redirectFromNumericId?: boolean }> {
  const origin = opts.origin || getSiteOrigin()
  const key = String(opts.slugOrId || '').trim()
  const fallbackPath = `/s/${key || 'store'}`
  const fallback = fallbackSeo(fallbackPath, origin)

  if (!key) return { seo: fallback }

  try {
    const store = await loadPublicStoreProfile(key)
    if (!store) return { seo: fallback }

    const canonicalPath = `/s/${store.slug}`
    const title = `${store.name} — Crypto payments`
    const description =
      store.intro ||
      `${store.name} accepts cryptocurrency payments${
        store.currency ? ` in ${store.currency}` : ''
      } via ${APP_NAME}.`
    const pageUrl = toAbsoluteUrl(canonicalPath, origin)
    const image = store.logoUrl
      ? toAbsoluteUrl(store.logoUrl, origin)
      : toAbsoluteUrl(DEFAULT_IMAGE, origin)

    const redirectFromNumericId = /^\d+$/.test(key) && key !== store.slug

    return {
      profileSlug: store.slug,
      redirectFromNumericId,
      seo: {
        title,
        description: description.slice(0, 160),
        image,
        canonicalPath,
        noIndex: false,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: store.name,
          url: pageUrl,
          logo: store.logoUrl ? toAbsoluteUrl(store.logoUrl, origin) : undefined,
          description: description.slice(0, 300),
          ...(store.website ? { sameAs: [store.website] } : {}),
        },
      },
    }
  } catch (e) {
    console.error('[seo] loadStoreSeo', e)
    return { seo: fallback }
  }
}
