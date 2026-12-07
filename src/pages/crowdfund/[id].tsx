import Index from '@/components/Index'
import { PageSeoHead } from '@/components/Common/PageSeoHead'
import { type PageSeo } from '@/utils/seo'
import type { GetServerSideProps, InferGetServerSidePropsType } from 'next'

export const getServerSideProps: GetServerSideProps<{ seo: PageSeo }> = async (ctx) => {
  return {
    props: {
      seo: {
        title: 'Crowdfund',
        description: 'Contribute with crypto.',
        image: '',
        canonicalPath: `/crowdfund/${ctx.params?.id || ''}`,
        noIndex: true,
      },
    },
  }
}

export default function CrowdfundPage({
  seo,
}: InferGetServerSidePropsType<typeof getServerSideProps>) {
  return (
    <>
      <PageSeoHead seo={seo} />
      <Index />
    </>
  )
}
