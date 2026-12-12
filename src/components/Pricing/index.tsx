import { PricingPlans } from '@/components/Pricing/PricingPlans'
import { PageHeader, PageShell } from '@/components/Layout/PageHeader'
import { useTranslation } from 'react-i18next'

const PricingPage = () => {
  const { t } = useTranslation()

  return (
    <PageShell>
      <PageHeader title={t('pricing.title')} description={t('pricing.pageDesc')} />
      <PricingPlans variant="dashboard" showFaq id="pricing" />
    </PageShell>
  )
}

export default PricingPage
