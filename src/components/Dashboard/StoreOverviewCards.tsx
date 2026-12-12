import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import {
  Banknote,
  Clock3,
  FileWarning,
  HandCoins,
  Receipt,
  Send,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { useHideSensitiveInfo } from '@/hooks/useHideSensitiveInfo'

export type StoreDashboardData = {
  currency: string
  currencySymbol: string
  priceSource?: string
  invoices: {
    processing: number
    settled: number
    expired: number
    invalid: number
    total: number
  }
  payouts: {
    awaitingApproval: number
    awaitingPayment: number
    inProgress: number
    completed: number
  }
  last7Days: {
    settledAmount: string
    settledCount: number
    createdCount: number
  }
  last30Days: {
    settledAmount: string
    settledCount: number
    createdCount: number
  }
}

type Props = {
  data: StoreDashboardData | null
  loading?: boolean
}

type Metric = {
  id: string
  label: string
  value: string
  hint: string
  href: string
  icon: typeof Receipt
  accent?: string
}

export default function StoreOverviewCards({ data, loading }: Props) {
  const { t } = useTranslation()
  const { hideSensitiveInfo, amount } = useHideSensitiveInfo()
  const symbol = data?.currencySymbol ?? ''
  const currencyCode = data?.currency ? `${data.currency} ` : ''
  const settled7d = data
    ? hideSensitiveInfo
      ? amount(data.last7Days.settledAmount)
      : `${currencyCode}${symbol}${data.last7Days.settledAmount}`
    : '—'
  const settled30d = data
    ? hideSensitiveInfo
      ? amount(data.last30Days.settledAmount)
      : `${currencyCode}${symbol}${data.last30Days.settledAmount}`
    : '—'
  const metrics: Metric[] = [
    {
      id: 'settled7d',
      label: t('dashboard.storeOverview.settled7d'),
      value: settled7d,
      hint: data
        ? t('dashboard.storeOverview.paidCreated', {
            paid: data.last7Days.settledCount,
            created: data.last7Days.createdCount,
          })
        : t('common.loading'),
      href: '/payments/invoices',
      icon: Banknote,
      accent: 'text-teal-700 dark:text-teal-300',
    },
    {
      id: 'settled30d',
      label: t('dashboard.storeOverview.settled30d'),
      value: settled30d,
      hint: data
        ? t('dashboard.storeOverview.paidCreated', {
            paid: data.last30Days.settledCount,
            created: data.last30Days.createdCount,
          })
        : t('common.loading'),
      href: '/payments/invoices',
      icon: Receipt,
    },
    {
      id: 'processing',
      label: t('dashboard.storeOverview.processingInvoices'),
      value: data ? String(data.invoices.processing) : '—',
      hint: t('dashboard.storeOverview.awaitingPayment'),
      href: '/payments/invoices',
      icon: Clock3,
      accent:
        data && data.invoices.processing > 0
          ? 'text-amber-700 dark:text-amber-300'
          : undefined,
    },
    {
      id: 'awaiting-payout',
      label: t('dashboard.storeOverview.awaitingPayouts'),
      value: data ? String(data.payouts.awaitingPayment) : '—',
      hint:
        data && data.payouts.awaitingApproval > 0
          ? t('dashboard.storeOverview.needApproval', { count: data.payouts.awaitingApproval })
          : t('dashboard.storeOverview.readyToSend'),
      href: '/payments/payouts',
      icon: Send,
      accent:
        data && data.payouts.awaitingPayment > 0
          ? 'text-amber-700 dark:text-amber-300'
          : undefined,
    },
    {
      id: 'in-progress-payout',
      label: t('dashboard.storeOverview.payoutsInProgress'),
      value: data ? String(data.payouts.inProgress) : '—',
      hint: t('dashboard.storeOverview.sentNotComplete'),
      href: '/payments/payouts',
      icon: HandCoins,
    },
    {
      id: 'expired',
      label: t('dashboard.storeOverview.expiredInvoices'),
      value: data ? String(data.invoices.expired) : '—',
      hint: data
        ? t('dashboard.storeOverview.settledTotal', { count: data.invoices.settled })
        : t('common.loading'),
      href: '/payments/invoices',
      icon: FileWarning,
    },
  ]

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {metrics.map((metric) => {
        const Icon = metric.icon
        return (
          <Link key={metric.id} href={metric.href} className="group">
            <Card
              className={cn(
                'h-full transition-colors hover:bg-muted/40',
                loading && 'opacity-70'
              )}
            >
              <CardContent className="flex items-start gap-3 pt-1">
                <div className="rounded-md bg-muted p-2 text-muted-foreground">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {metric.label}
                  </p>
                  <p
                    className={cn(
                      'mt-1 text-2xl font-semibold tabular-nums tracking-tight',
                      metric.accent
                    )}
                  >
                    {metric.value}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{metric.hint}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        )
      })}
    </div>
  )
}
