import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/Common/PageHeader'
import AssistantPanel from '@/components/Ai/AssistantPanel'
import UsageDashboard from '@/components/Ai/UsageDashboard'
import { Http } from '@/utils/http/http'
import { useStorePresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'

const AssistantPage = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const { storeId, storeName } = useStorePresistStore(
    useShallow((state) => ({ storeId: state.storeId, storeName: state.storeName }))
  )
  const orderId = typeof router.query.order_id === 'string' ? router.query.order_id : ''

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <PageHeader
        title={t('assistant.pageTitle')}
        description={
          storeName
            ? t('assistant.pageDescNamed', { store: storeName })
            : t('assistant.pageDesc')
        }
      />
      <AssistantPanel orderId={orderId || undefined} />
      <UsageDashboard endpoint={Http.ai_usage} storeId={storeId} />
    </div>
  )
}

export default AssistantPage
