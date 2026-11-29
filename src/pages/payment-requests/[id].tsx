import Index from '@/components/Index'
import { PageSeoHead } from '@/components/Common/PageSeoHead'
import { loadPaymentRequestSeo } from '@/lib/seo/checkout-meta'
import { getSiteOrigin, type PageSeo } from '@/utils/seo'
import type { GetServerSideProps, InferGetServerSidePropsType } from 'next'

export const getServerSideProps: GetServerSideProps<{ seo: PageSeo }> = async (ctx) => {
  const id = typeof ctx.params?.id === 'string' ? ctx.params.id : ''
  const t = typeof ctx.query.t === 'string' ? ctx.query.t : ''
  const origin = getSiteOrigin(ctx.req)
  const seo = await loadPaymentRequestSeo({ id, accessToken: t, origin })
  return { props: { seo } }
}

export default function PaymentRequestPage({
  seo,
}: InferGetServerSidePropsType<typeof getServerSideProps>) {
  return (
    <>
      <PageSeoHead seo={seo} />
      <Index />
    </>
  )
}
