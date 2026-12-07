import Index from '@/components/Index'
import { PageSeoHead } from '@/components/Common/PageSeoHead'
import { type PageSeo } from '@/utils/seo'
import type { GetServerSideProps, InferGetServerSidePropsType } from 'next'

export const getServerSideProps: GetServerSideProps<{ seo: PageSeo }> = async (ctx) => {
  return {
    props: {
      seo: {
        title: 'Pay with crypto',
        description: 'Complete your crypto payment.',
        image: '',
        canonicalPath: `/pay/${ctx.params?.id || ''}`,
        noIndex: true,
      },
    },
  }
}

export default function PayButtonPage({
  seo,
}: InferGetServerSidePropsType<typeof getServerSideProps>) {
  return (
    <>
      <PageSeoHead seo={seo} />
      <Index />
    </>
  )
}
