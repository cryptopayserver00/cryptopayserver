import Index from '@/components/Index'
import { PageSeoHead } from '@/components/Common/PageSeoHead'
import { buildHomeSeo } from '@/lib/seo/checkout-meta'
import { getSiteOrigin, stripUndefined, type PageSeo } from '@/utils/seo'
import type { GetServerSideProps, InferGetServerSidePropsType } from 'next'

export const getServerSideProps: GetServerSideProps<{ seo: PageSeo }> = async ({ req }) => {
  const origin = getSiteOrigin(req)
  const seo = stripUndefined(buildHomeSeo(origin))
  return { props: { seo } }
}

export default function HomePage({
  seo,
}: InferGetServerSidePropsType<typeof getServerSideProps>) {
  return (
    <>
      <PageSeoHead seo={seo} />
      <Index />
    </>
  )
}
