import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import {
  AlertTriangle,
  ChevronRight,
  Contact,
  KeyRound,
  Lock,
  RadioTower,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { useSnackPresistStore, useWalletPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'

type WalletSummary = {
  name: string
  hasPassword: boolean
  isBackup: boolean
  receiveOnly: boolean
  hardwareVendor: string
}

const Manage = () => {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState<WalletSummary | null>(null)

  const menuItems = useMemo(
    () => [
      {
        href: '/wallets/manage/wallet',
        label: t('wallets.manage.menuWallet'),
        description: t('wallets.manage.menuWalletDesc'),
        icon: Wallet,
      },
      {
        href: '/wallets/manage/password',
        label: t('wallets.manage.menuPassword'),
        description: t('wallets.manage.menuPasswordDesc'),
        icon: Lock,
      },
      {
        href: '/wallets/manage/privatekey',
        label: t('wallets.manage.menuPrivateKey'),
        description: t('wallets.manage.menuPrivateKeyDesc'),
        icon: KeyRound,
      },
      {
        href: '/wallets/manage/addressbook',
        label: t('wallets.manage.menuAddressBook'),
        description: t('wallets.manage.menuAddressBookDesc'),
        icon: Contact,
      },
      {
        href: '/wallets/manage/network',
        label: t('wallets.manage.menuNetwork'),
        description: t('wallets.manage.menuNetworkDesc'),
        icon: RadioTower,
      },
      {
        href: '/wallets/manage/audit',
        label: t('wallets.manage.menuAudit'),
        description: t('wallets.manage.menuAuditDesc'),
        icon: ShieldCheck,
      },
    ],
    [t]
  )

  const { walletId } = useWalletPresistStore(
    useShallow((state) => ({
      walletId: state.walletId,
    }))
  )

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      if (!walletId) {
        if (!cancelled) {
          setSummary(null)
          setLoading(false)
        }
        return
      }

      setLoading(true)
      try {
        const response: any = await axios.get(Http.find_wallet_by_id, {
          params: { id: walletId },
        })
        if (cancelled) return
        if (response.result && response.data) {
          setSummary({
            name: response.data.name || t('wallets.manage.untitledWallet'),
            hasPassword: Boolean(response.data.hasPassword || response.data.password),
            isBackup: response.data.isBackup === 1 || response.data.isBackup === true,
            receiveOnly: Boolean(
              response.data.receiveOnly ||
                response.data.kind === 'hardware' ||
                response.data.kind === 'watch_only'
            ),
            hardwareVendor: String(response.data.hardwareVendor || ''),
          })
        } else {
          setSummary(null)
        }
      } catch (e) {
        if (!cancelled) {
          setSummary(null)
          setSnackSeverity('error')
          setSnackMessage(getApiErrorMessage(e))
          setSnackOpen(true)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [walletId, setSnackSeverity, setSnackMessage, setSnackOpen, t])

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">{t('wallets.manage.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('wallets.manage.description')}</p>
      </div>

      {loading ? (
        <LoadingBlock label={t('wallets.manage.loadingWallet')} compact />
      ) : !walletId || !summary ? (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              {t('wallets.manage.noActiveTitle')}
            </CardTitle>
            <CardDescription>{t('wallets.manage.noActiveDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/wallet/create">{t('wallets.manage.createWallet')}</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/wallet/import">{t('wallets.manage.importWallet')}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="mb-6">
          <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('wallets.manage.activeWallet')}
              </p>
              <p className="mt-1 truncate text-lg font-semibold">{summary.name}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge
                  className={cn(
                    'border-transparent',
                    summary.isBackup
                      ? 'bg-green-100 text-green-800 hover:bg-green-100'
                      : 'bg-amber-100 text-amber-900 hover:bg-amber-100'
                  )}
                >
                  {summary.isBackup ? t('wallets.manage.backedUp') : t('wallets.manage.backupNeeded')}
                </Badge>
                <Badge
                  className={cn(
                    'border-transparent',
                    summary.hasPassword
                      ? 'bg-green-100 text-green-800 hover:bg-green-100'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-100'
                  )}
                >
                  {summary.hasPassword
                    ? t('wallets.manage.paymentPasswordOn')
                    : t('wallets.manage.noPaymentPassword')}
                </Badge>
                {summary.receiveOnly ? (
                  <Badge className="border-transparent bg-slate-100 text-slate-700 hover:bg-slate-100">
                    {t('wallets.receiveOnly.badge')}
                    {summary.hardwareVendor ? ` · ${summary.hardwareVendor}` : ''}
                  </Badge>
                ) : null}
              </div>
              {summary.receiveOnly ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  {t('wallets.receiveOnly.hint')}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {!summary.isBackup && !summary.receiveOnly ? (
                <Button asChild className="bg-teal-800 hover:bg-teal-700">
                  <Link href="/wallet/phrase/intro">{t('wallets.manage.backupNow')}</Link>
                </Button>
              ) : null}
              <Button variant="outline" asChild>
                <Link href="/wallets/manage/wallet">{t('wallets.manage.openWalletSettings')}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <nav className="space-y-2">
        {menuItems.map((item) => {
          const Icon = item.icon
          const disabled = !walletId && item.href !== '/wallets/manage/audit'
          const body = (
            <>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium leading-none">{item.label}</p>
                <p className="mt-1.5 text-sm text-muted-foreground">{item.description}</p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
            </>
          )

          if (disabled) {
            return (
              <div
                key={item.href}
                className="flex cursor-not-allowed items-center gap-3 rounded-xl border bg-card/60 px-4 py-3.5 opacity-60"
                aria-disabled
              >
                {body}
              </div>
            )
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 transition-colors hover:bg-muted/50"
            >
              {body}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

export default Manage
