import Head from 'next/head'
import { APP_NAME } from '@/packages/constants'
import type { PageSeo } from '@/utils/seo'
import { getSiteOrigin, safeJsonLd, toAbsoluteUrl } from '@/utils/seo'

type Props = {
  seo: PageSeo
  ogType?: 'website' | 'article' | 'product'
}

/** SSR-friendly Head for independent pages (checkout today; merchant intro later). */
export function PageSeoHead({ seo, ogType = 'website' }: Props) {
  const origin = getSiteOrigin()
  const title = seo.title.includes(APP_NAME) ? seo.title : `${seo.title} | ${APP_NAME}`
  const canonicalUrl = toAbsoluteUrl(seo.canonicalPath === '/' ? '/' : seo.canonicalPath, origin)
  const image = toAbsoluteUrl(seo.image, origin)

  return (
    <Head>
      <title>{title}</title>
      <meta name="description" content={seo.description} />
      <meta name="robots" content={seo.noIndex ? 'noindex, nofollow' : 'index, follow'} />
      <link rel="canonical" href={canonicalUrl} />
      <meta property="og:type" content={ogType} />
      <meta property="og:site_name" content={APP_NAME} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={seo.description} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:image" content={image} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={seo.description} />
      <meta name="twitter:image" content={image} />
      {seo.jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(seo.jsonLd) }}
        />
      ) : null}
    </Head>
  )
}
