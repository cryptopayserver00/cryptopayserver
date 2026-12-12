import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExternalLink, Loader2, RefreshCw, ShieldAlert, ShieldOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import axios from '@/utils/http/axios'
import { Http } from '@/utils/http/http'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { GetBlockchainAddressUrlByChainIds } from '@/utils/web3'
import { CHAINS } from '@/packages/constants/blockchain'
import {
  useSnackPresistStore,
  useUserPresistStore,
} from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'
import { promptAccountPassword, promptWalletPasswordIfNeeded } from '@/utils/wallet-password'

type AllowanceRow = {
  tokenAddress: string
  tokenSymbol: string
  spender: string
  spenderName: string
  risk: string
  allowance: string
  unlimited: boolean
}

type Props = {
  walletId: number
  storeId: number
  chainId: number
  network: string
  chainName: string
}

export default function SpendingCapsPanel({
  walletId,
  storeId,
  chainId,
  network,
  chainName,
}: Props) {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<AllowanceRow[]>([])
  const [supported, setSupported] = useState(true)
  const [note, setNote] = useState<string>()
  const [revokingKey, setRevokingKey] = useState<string | null>(null)

  const { userId } = useUserPresistStore(useShallow((s) => ({ userId: s.userId })))
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((s) => ({
      setSnackSeverity: s.setSnackSeverity,
      setSnackMessage: s.setSnackMessage,
      setSnackOpen: s.setSnackOpen,
    }))
  )

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const response: any = await axios.get(Http.find_token_allowances, {
        params: {
          wallet_id: walletId,
          store_id: storeId,
          chain_id: chainId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })
      if (response.result && response.data) {
        setItems(response.data.items || [])
        setSupported(Boolean(response.data.supported))
        setNote(response.data.note || undefined)
      } else {
        setItems([])
        setSnackSeverity('error')
        setSnackMessage(response.message || t('wallets.assets.spendingCaps.loadFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setItems([])
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setLoading(false)
    }
  }, [walletId, storeId, chainId, network, setSnackSeverity, setSnackMessage, setSnackOpen, t])

  const riskBadge = (risk: string) => {
    let label = t('wallets.assets.spendingCaps.riskLevel.unknown')
    if (risk === 'high') label = t('wallets.assets.spendingCaps.riskLevel.high')
    else if (risk === 'medium') label = t('wallets.assets.spendingCaps.riskLevel.medium')
    else if (risk === 'low') label = t('wallets.assets.spendingCaps.riskLevel.low')
    const variant =
      risk === 'high'
        ? 'destructive'
        : risk === 'medium'
          ? 'secondary'
          : 'outline'
    return <Badge variant={variant}>{label}</Badge>
  }

  useEffect(() => {
    void load()
  }, [load])

  const onRevoke = async (row: AllowanceRow) => {
    const key = `${row.tokenAddress}-${row.spender}`
    try {
      const accountPassword = await promptAccountPassword(
        t('wallets.assets.spendingCaps.promptRevokePassword')
      )
      if (accountPassword === null) return

      let walletPassword: string | undefined
      try {
        const pwd = await promptWalletPasswordIfNeeded(walletId)
        if (pwd === null) return
        walletPassword = pwd
      } catch (e) {
        setSnackSeverity('error')
        setSnackMessage(
          e instanceof Error ? e.message : t('wallets.assets.spendingCaps.walletPasswordRequired')
        )
        setSnackOpen(true)
        return
      }

      setRevokingKey(key)
      const response: any = await axios.post(Http.revoke_token_allowance, {
        user_id: userId,
        wallet_id: walletId,
        store_id: storeId,
        chain_id: chainId,
        network: network === 'mainnet' ? 1 : 2,
        token_address: row.tokenAddress,
        spender: row.spender,
        account_password: accountPassword,
        wallet_password: walletPassword,
      })

      if (response.result && response.data?.hash) {
        const hash = String(response.data.hash)
        setSnackSeverity('success')
        setSnackMessage(t('wallets.assets.spendingCaps.revokeSubmitted', { hash: hash.slice(0, 10) }))
        setSnackOpen(true)
        await load()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('wallets.assets.spendingCaps.revokeFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setRevokingKey(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t('wallets.assets.spendingCaps.title')}</h2>
          <p className="text-sm text-muted-foreground">
            {t('wallets.assets.spendingCaps.subtitle', { chainName })}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()} className="gap-1.5">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('common.refresh')}
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t('wallets.assets.spendingCaps.scanning')}
        </div>
      ) : !supported ? (
        <EmptyState title={t('wallets.assets.spendingCaps.notSupported')} description={note || ''} />
      ) : items.length === 0 ? (
        <EmptyState
          title={t('wallets.assets.spendingCaps.emptyTitle')}
          description={note || t('wallets.assets.spendingCaps.emptyDesc')}
        />
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('wallets.assets.spendingCaps.token')}</TableHead>
                <TableHead>{t('wallets.assets.spendingCaps.spender')}</TableHead>
                <TableHead>{t('wallets.assets.spendingCaps.risk')}</TableHead>
                <TableHead>{t('wallets.assets.spendingCaps.allowance')}</TableHead>
                <TableHead className="text-right">{t('wallets.assets.spendingCaps.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((row) => {
                const key = `${row.tokenAddress}-${row.spender}`
                return (
                  <TableRow key={key}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{row.tokenSymbol}</p>
                        <a
                          className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground hover:text-foreground"
                          href={GetBlockchainAddressUrlByChainIds(
                            network === 'mainnet',
                            chainId as CHAINS,
                            row.tokenAddress
                          )}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {row.tokenAddress.slice(0, 8)}…
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{row.spenderName}</p>
                        <a
                          className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground hover:text-foreground"
                          href={GetBlockchainAddressUrlByChainIds(
                            network === 'mainnet',
                            chainId as CHAINS,
                            row.spender
                          )}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {row.spender.slice(0, 8)}…
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </TableCell>
                    <TableCell>{riskBadge(row.risk)}</TableCell>
                    <TableCell>
                      <span className={row.unlimited ? 'font-medium text-amber-700 dark:text-amber-400' : 'font-mono text-sm'}>
                        {row.unlimited ? t('wallets.assets.spendingCaps.unlimited') : row.allowance}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        disabled={revokingKey === key}
                        onClick={() => void onRevoke(row)}
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        {revokingKey === key
                          ? t('wallets.assets.spendingCaps.revoking')
                          : t('wallets.assets.spendingCaps.revoke')}
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {note && items.length > 0 ? <p className="text-xs text-muted-foreground">{note}</p> : null}
    </div>
  )
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-16 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted">
        <ShieldAlert className="h-5 w-5 text-muted-foreground" />
      </div>
      <p className="font-medium">{title}</p>
      {description ? <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p> : null}
    </div>
  )
}
