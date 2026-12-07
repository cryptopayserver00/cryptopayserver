import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowRight,
  FileText,
  Gift,
  KeyRound,
  ShieldAlert,
  Store,
  Wallet,
} from 'lucide-react'
import { GuideChecklist } from '@/components/Guide/GuideChecklist'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import PaymentAnalyticsChart from './PaymentAnalyticsChart'
import StoreOverviewCards, { type StoreDashboardData } from './StoreOverviewCards'
import WalletBalancesCard from './WalletBalancesCard'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore, useWalletPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { syncWalletForStore } from '@/utils/sync-wallet-for-store'
import { ORDER_STATUS, PAYOUT_STATUS } from '@/packages/constants'
import InvoiceDataGrid from '@/components/DataList/InvoiceDataGrid'
import PayoutDataGrid from '@/components/DataList/PayoutDataGrid'
import { PageHeader, PageShell } from '@/components/Layout/PageHeader'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'

type SetupItem = {
  id: string
  title: string
  description: string
  href: string
  icon: typeof Store
  tone?: 'amber' | 'sky'
}

const Dashboard = () => {
  const [enablePasswordWarn, setEnablePasswordWarn] = useState(false)
  const [enableBackupWarn, setEnableBackupWarn] = useState(false)
  const [overview, setOverview] = useState<StoreDashboardData | null>(null)
  const [overviewLoading, setOverviewLoading] = useState(false)

  const { network } = useUserPresistStore(
    useShallow((state) => ({
      network: state.network,
    }))
  )

  const { storeId, storeName, isStore, setStoreCurrency, setStorePriceSource } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
      storeName: state.storeName,
      isStore: state.isStore,
      setStoreCurrency: state.setStoreCurrency,
      setStorePriceSource: state.setStorePriceSource,
    }))
  )

  const { walletId, isWallet } = useWalletPresistStore(
    useShallow((state) => ({
      walletId: state.walletId,
      isWallet: state.isWallet,
    }))
  )

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const initWalletWarnings = async (currentWalletId: number) => {
    try {
      if (!currentWalletId) {
        setEnablePasswordWarn(false)
        setEnableBackupWarn(false)
        return
      }

      const response: any = await axios.get(Http.find_wallet_by_id, {
        params: {
          id: currentWalletId,
        },
      })

      if (response.result && !response.data.hasPassword) {
        setEnablePasswordWarn(true)
      } else {
        setEnablePasswordWarn(false)
      }

      if (response.result && response.data.isBackup === 2) {
        setEnableBackupWarn(true)
      } else {
        setEnableBackupWarn(false)
      }
    } catch (e) {
      console.error(e)
    }
  }

  const loadOverview = async (currentStoreId: number, currentNetwork: string) => {
    try {
      setOverviewLoading(true)
      if (!currentStoreId) {
        setOverview(null)
        return
      }

      const response: any = await axios.get(Http.find_store_dashboard, {
        params: {
          id: currentStoreId,
          network: currentNetwork === 'mainnet' ? 1 : 2,
        },
      })

      if (response.result) {
        setOverview(response.data)
        // Keep local store currency in sync with DB (avoids stale USD after Settings change).
        if (response.data?.currency) {
          setStoreCurrency(String(response.data.currency))
        }
        if (response.data?.priceSource) {
          setStorePriceSource(String(response.data.priceSource))
        }
      } else {
        setOverview(null)
      }
    } catch (e) {
      setOverview(null)
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setOverviewLoading(false)
    }
  }

  useEffect(() => {
    // Recover wallet after logout/login when local isWallet was cleared but DB still has it.
    if (!isStore || !storeId) return
    if (isWallet && walletId) return
    void syncWalletForStore(storeId)
  }, [isStore, storeId, isWallet, walletId])

  useEffect(() => {
    void initWalletWarnings(walletId)
  }, [walletId])

  useEffect(() => {
    if (!isStore || !storeId) {
      setOverview(null)
      return
    }
    void loadOverview(storeId, network)
  }, [isStore, storeId, network])

  const setupItems = useMemo(() => {
    const items: SetupItem[] = []
    if (!isStore) {
      items.push({
        id: 'store',
        title: 'Create a store',
        description: 'Stores collect payments and manage invoices.',
        href: '/stores/create',
        icon: Store,
      })
    }
    if (isStore && !isWallet) {
      items.push({
        id: 'wallet',
        title: 'Create a wallet',
        description: 'You need a wallet before accepting crypto.',
        href: '/wallet/create',
        icon: Wallet,
      })
    }
    if (enablePasswordWarn) {
      items.push({
        id: 'password',
        title: 'Set a wallet password',
        description: 'Protect spending and sensitive wallet actions.',
        href: '/wallet/setPassword',
        icon: KeyRound,
      })
    }
    if (enableBackupWarn) {
      items.push({
        id: 'backup',
        title: 'Back up your recovery phrase',
        description: 'Write down your mnemonic so you can restore the wallet.',
        href: '/wallet/phrase/intro',
        icon: ShieldAlert,
      })
    }
    if (isStore && isWallet && network === 'testnet') {
      items.push({
        id: 'freecoin',
        title: 'Get testnet coins',
        description: 'This network has no real value — claim faucet funds to try payments.',
        href: '/freecoin',
        icon: Gift,
        tone: 'sky',
      })
    }
    return items
  }, [enableBackupWarn, enablePasswordWarn, isStore, isWallet, network])

  const showActionQueues = isStore && isWallet
  const showInProgressPayouts = (overview?.payouts.inProgress ?? 0) > 0
  const showAwaitingApproval = (overview?.payouts.awaitingApproval ?? 0) > 0

  return (
    <PageShell>
      <PageHeader
        title={storeName || 'Dashboard'}
        description={
          storeName
            ? 'Store activity, wallet balances, and items that need attention.'
            : 'Get started by creating a store and wallet.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {network === 'testnet' ? (
              <Badge variant="outline" className="border-sky-300 text-sky-700 dark:text-sky-300">
                Testnet
              </Badge>
            ) : (
              <Badge variant="outline">Mainnet</Badge>
            )}
            {isStore && isWallet ? (
              <Button asChild size="sm" className="gap-1.5">
                <Link href="/payments/invoices">
                  <FileText className="h-4 w-4" />
                  Create invoice
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      {setupItems.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {setupItems.map((item) => {
            const Icon = item.icon
            const tone =
              item.tone === 'sky'
                ? 'border-sky-200 bg-sky-50/70 dark:border-sky-900 dark:bg-sky-950/30'
                : 'border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30'
            return (
              <Link
                key={item.id}
                href={item.href}
                className={cn(
                  'group flex items-start gap-3 rounded-xl border p-4 transition-colors hover:bg-background',
                  tone
                )}
              >
                <div className="mt-0.5 rounded-md bg-background/80 p-2 text-foreground shadow-sm">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{item.title}</p>
                    {item.tone !== 'sky' ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
                </div>
                <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Link>
            )
          })}
        </div>
      ) : null}

      {isStore && isWallet ? (
        <GuideChecklist
          guideId="dashboard-merchant-ready"
          storeId={storeId}
          title="Finish store setup"
          description="Optional but recommended before going live. Dismiss anytime — reopen from the guide link."
          steps={[
            {
              id: 'invoice',
              title: 'Create your first invoice',
              description: 'Verify pricing, destination address, and settlement.',
              href: '/payments/invoices',
              markable: true,
              done: (overview?.invoices.total ?? 0) > 0,
            },
            {
              id: 'email',
              title: 'Configure store email',
              description: 'SMTP + a Settled invoice rule so buyers and ops get mail.',
              href: '/settings?tab=emails',
              markable: true,
            },
            {
              id: 'notifications',
              title: 'Review in-app notifications',
              description: 'Turn on escrow, payout, and security alerts you care about.',
              href: '/account?tab=notifications',
              markable: true,
            },
            {
              id: 'webhooks',
              title: 'Add a webhook endpoint',
              description: 'Push invoice and escrow events to your booking backend.',
              href: '/settings?tab=webhooks',
              markable: true,
            },
            {
              id: '2fa',
              title: 'Enable two-factor authentication',
              description: 'Protect login for anyone who can approve payouts.',
              href: '/account?tab=tfauthentication',
              markable: true,
            },
            {
              id: 'escrow',
              title: 'Decide on escrow / CREATE2',
              description: 'Hold funds until booking confirmation; optional per-invoice deposits.',
              href: '/settings?tab=escrow',
              markable: true,
            },
          ]}
        />
      ) : null}

      {isStore ? (
        <StoreOverviewCards data={overview} loading={overviewLoading} />
      ) : null}

      {isStore && isWallet ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Payment analytics</CardTitle>
            <CardDescription>
              Settled volume and invoice activity for the selected period.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PaymentAnalyticsChart />
          </CardContent>
        </Card>
      ) : null}

      {isStore && isWallet ? <WalletBalancesCard /> : null}

      {showActionQueues ? (
        <>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <div>
                <CardTitle className="text-base">Processing invoices</CardTitle>
                <CardDescription className="mt-1">
                  Open invoices waiting for payment
                  {overview ? ` · ${overview.invoices.processing}` : ''}
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <Link href="/payments/invoices">
                  View all
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              <InvoiceDataGrid source="dashboard" orderStatus={ORDER_STATUS.Processing} />
            </CardContent>
          </Card>

          {showAwaitingApproval ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                <div>
                  <CardTitle className="text-base">Awaiting approval</CardTitle>
                  <CardDescription className="mt-1">
                    Payouts that need review before sending
                    {overview ? ` · ${overview.payouts.awaitingApproval}` : ''}
                  </CardDescription>
                </div>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link href="/payments/payouts">
                    View all
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                <PayoutDataGrid status={PAYOUT_STATUS.AwaitingApproval} />
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
              <div>
                <CardTitle className="text-base">Awaiting payouts</CardTitle>
                <CardDescription className="mt-1">
                  Approved payouts ready to send
                  {overview ? ` · ${overview.payouts.awaitingPayment}` : ''}
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <Link href="/payments/payouts">
                  View all
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              <PayoutDataGrid status={PAYOUT_STATUS.AwaitingPayment} />
            </CardContent>
          </Card>

          {showInProgressPayouts ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                <div>
                  <CardTitle className="text-base">Payouts in progress</CardTitle>
                  <CardDescription className="mt-1">
                    Broadcast or pending confirmation — mark paid when confirmed
                    {overview ? ` · ${overview.payouts.inProgress}` : ''}
                  </CardDescription>
                </div>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link href="/payments/payouts">
                    View all
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                <PayoutDataGrid status={PAYOUT_STATUS.InProgress} />
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}
    </PageShell>
  )
}

export default Dashboard
