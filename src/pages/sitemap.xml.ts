import type { GetServerSideProps, GetServerSidePropsContext } from 'next'
import { listPublicStoresForSitemap } from '@/lib/store/public-store'
import { getSiteOrigin } from '@/utils/seo'

function escapeXml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

interface SitemapUrl {
  loc: string
  lastmod?: string
  changefreq: string
  priority: string
}

/**
 * Marketing sitemap: homepage + published merchant promotion pages (/s/{slug}).
 * Auth, dashboard, and checkout URLs stay out (privacy + noindex).
 */
export const getServerSideProps: GetServerSideProps = async ({
  res,
  req,
}: GetServerSidePropsContext) => {
  const origin = getSiteOrigin(req)

  const urls: SitemapUrl[] = [
    { loc: origin, changefreq: 'weekly', priority: '1.0' },
  ]

  try {
    const stores = await listPublicStoresForSitemap()
    for (const store of stores) {
      urls.push({
        loc: `${origin}/s/${encodeURIComponent(store.slug)}`,
        lastmod: store.updatedAt.toISOString().slice(0, 10),
        changefreq: 'weekly',
        priority: '0.7',
      })
    }
  } catch (e) {
    console.error('[sitemap] store listing failed', e)
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    ${u.lastmod ? `<lastmod>${escapeXml(u.lastmod)}</lastmod>` : ''}
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`

  res.setHeader('Content-Type', 'text/xml')
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=600')
  res.write(xml)
  res.end()

  return { props: {} }
}

export default function SiteMap() {
  return null
}
