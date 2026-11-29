import { useEffect, useState } from 'react'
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

const menuItems = [
  {
    href: '/wallets/manage/wallet',
    label: 'Wallet & coins',
    description: 'Rename wallet, check backup status, and enable tokens for invoices.',
    icon: Wallet,
  },
  {
    href: '/wallets/manage/password',
    label: 'Payment password',
    description: 'Require a wallet password before sending funds.',
    icon: Lock,
  },
  {
    href: '/wallets/manage/privatekey',
    label: 'Private keys',
    description: 'Export chain private keys after account verification.',
    icon: KeyRound,
  },
  {
    href: '/wallets/manage/addressbook',
    label: 'Address book',
    description: 'Save frequent payout and send destinations.',
    icon: Contact,
  },
  {
    href: '/wallets/manage/network',
    label: 'Networks',
    description: 'Review RPC endpoints and explorer URLs for each chain.',
    icon: RadioTower,
  },
  {
    href: '/wallets/manage/audit',
    label: 'Security & open source',
    description: 'Transparency notes and the CryptoPayServer GitHub repository.',
    icon: ShieldCheck,
  },
]

type WalletSummary = {
  name: string
  hasPassword: boolean
  isBackup: boolean
}

const Manage = () => {
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState<WalletSummary | null>(null)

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
            name: response.data.name || 'Untitled wallet',
            hasPassword: Boolean(response.data.hasPassword || response.data.password),
            isBackup: response.data.isBackup === 1 || response.data.isBackup === true,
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
  }, [walletId, setSnackSeverity, setSnackMessage, setSnackOpen])

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Wallet Management</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Secure your seed, control which coins appear on invoices, and manage destinations.
        </p>
      </div>

      {loading ? (
        <LoadingBlock label="Loading wallet…" compact />
      ) : !walletId || !summary ? (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              No active wallet
            </CardTitle>
            <CardDescription>
              Create or import a wallet for this store before using management tools.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/wallet/create">Create wallet</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/wallet/import">Import wallet</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="mb-6">
          <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Active wallet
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
                  {summary.isBackup ? 'Backed up' : 'Backup needed'}
                </Badge>
                <Badge
                  className={cn(
                    'border-transparent',
                    summary.hasPassword
                      ? 'bg-green-100 text-green-800 hover:bg-green-100'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-100'
                  )}
                >
                  {summary.hasPassword ? 'Payment password on' : 'No payment password'}
                </Badge>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!summary.isBackup ? (
                <Button asChild className="bg-teal-800 hover:bg-teal-700">
                  <Link href="/wallet/phrase/intro">Back up now</Link>
                </Button>
              ) : null}
              <Button variant="outline" asChild>
                <Link href="/wallets/manage/wallet">Open wallet settings</Link>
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
