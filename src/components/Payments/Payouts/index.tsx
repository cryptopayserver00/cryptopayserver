import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader, PageShell } from '@/components/Layout/PageHeader'

import PayoutDataGrid from '../../DataList/PayoutDataGrid'
import MultisigProposals from './MultisigProposals'
import { PAYOUT_STATUS } from '@/packages/constants'

const Payouts = () => {
  const { t } = useTranslation()
  const [proposalsTick, setProposalsTick] = useState(0)
  const bumpProposals = useCallback(() => {
    setProposalsTick((n) => n + 1)
  }, [])

  const tabList = [
    {
      key: 'awaitingPayment',
      label: t('payments.payoutStatus.awaitingPayment'),
      status: PAYOUT_STATUS.AwaitingPayment,
    },
    {
      key: 'inProgress',
      label: t('payments.payoutStatus.inProgress'),
      status: PAYOUT_STATUS.InProgress,
    },
    {
      key: 'awaitingApproval',
      label: t('payments.payoutStatus.awaitingApproval'),
      status: PAYOUT_STATUS.AwaitingApproval,
    },
    {
      key: 'completed',
      label: t('payments.payoutStatus.completed'),
      status: PAYOUT_STATUS.Completed,
    },
    {
      key: 'cancelled',
      label: t('payments.payoutStatus.cancelled'),
      status: PAYOUT_STATUS.Cancelled,
    },
  ]

  return (
    <PageShell>
      <PageHeader
        title={t('payments.payouts.title')}
        description={t('payments.payouts.description')}
      />

      <div className="space-y-6">
        <MultisigProposals refreshToken={proposalsTick} />

        <Tabs defaultValue="awaitingPayment" className="w-full space-y-4">
          <div className="overflow-x-auto pb-1">
            <TabsList className="inline-flex h-10 w-full items-center justify-start rounded-md bg-muted p-1 text-muted-foreground sm:w-auto">
              {tabList.map((tab) => (
                <TabsTrigger
                  key={tab.key}
                  value={tab.key}
                  className="whitespace-nowrap px-3 py-1.5 text-sm font-medium transition-all focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm"
                >
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {tabList.map((tab) => (
            <TabsContent key={tab.key} value={tab.key} className="focus-visible:outline-none">
              <PayoutDataGrid status={tab.status} onMultisigProposed={bumpProposals} />
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </PageShell>
  )
}

export default Payouts
