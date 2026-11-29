import Index from '@/components/Index'
import { PageSeoHead } from '@/components/Common/PageSeoHead'
import { loadStoreSeo } from '@/lib/seo/store-meta'
import { loadPublicStoreProfile } from '@/lib/store/public-store'
import { getSiteOrigin, type PageSeo } from '@/utils/seo'
import type { GetServerSideProps, InferGetServerSidePropsType } from 'next'

export const getServerSideProps: GetServerSideProps<{ seo: PageSeo }> = async (ctx) => {
  const slugOrId = typeof ctx.params?.slug === 'string' ? ctx.params.slug : ''
  const origin = getSiteOrigin(ctx.req)

  if (!slugOrId) {
    return { notFound: true }
  }

  const profile = await loadPublicStoreProfile(slugOrId)
  if (!profile) {
    return { notFound: true }
  }

  // Legacy /s/{numericId} → permanent redirect to custom /s/{slug}
  if (/^\d+$/.test(slugOrId) && profile.slug && profile.slug !== slugOrId) {
    return {
      redirect: {
        destination: `/s/${profile.slug}`,
        permanent: true,
      },
    }
  }

  const { seo } = await loadStoreSeo({ slugOrId: profile.slug, origin })
  return { props: { seo } }
}

export default function StorePublicPage({
  seo,
}: InferGetServerSidePropsType<typeof getServerSideProps>) {
  return (
    <>
      <PageSeoHead seo={seo} />
      <Index />
    </>
  )
}
