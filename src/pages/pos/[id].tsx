import Index from '@/components/Index'
import { PageSeoHead } from '@/components/Common/PageSeoHead'
import { type PageSeo } from '@/utils/seo'
import type { GetServerSideProps, InferGetServerSidePropsType } from 'next'

export const getServerSideProps: GetServerSideProps<{ seo: PageSeo }> = async (ctx) => {
  return {
    props: {
      seo: {
        title: 'Point of Sale',
        description: 'Charge a crypto payment.',
        image: '',
        canonicalPath: `/pos/${ctx.params?.id || ''}`,
        noIndex: true,
      },
    },
  }
}

export default function PosPage({
  seo,
}: InferGetServerSidePropsType<typeof getServerSideProps>) {
  return (
    <>
      <PageSeoHead seo={seo} />
      <Index />
    </>
  )
}
