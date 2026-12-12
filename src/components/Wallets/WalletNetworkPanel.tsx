import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CHAINS } from '@/packages/constants/blockchain'
import type { WalletNetworkInfo } from '@/packages/web3/types'
import axios from '@/utils/http/axios'
import { Http } from '@/utils/http/http'

type Props = {
  chainId: CHAINS
  /** Store network string: 'mainnet' | 'testnet' */
  network: string
  className?: string
  /** Disable refresh while the parent page is loading */
  disabled?: boolean
}

/**
 * Chain-personalized Network metrics panel for wallet pages.
 * Fetches live data from find_network_info; soft-fails to empty cards.
 */
export default function WalletNetworkPanel({
  chainId,
  network,
  className,
  disabled = false,
}: Props) {
  const { t } = useTranslation()
  const [info, setInfo] = useState<WalletNetworkInfo | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [sweepEnabled, setSweepEnabled] = useState<boolean | null>(null)
  const [sweepMessage, setSweepMessage] = useState('')

  const load = useCallback(async () => {
    if (!chainId) return
    setRefreshing(true)
    try {
      const [networkResp, sweepResp]: any[] = await Promise.all([
        axios.get(Http.find_network_info, {
          params: {
            chain_id: chainId,
            network: network === 'mainnet' ? 1 : 2,
          },
        }),
        axios.get(Http.find_sweep_status, {
          params: {
            chain_id: chainId,
            network: network === 'mainnet' ? 1 : 2,
          },
        }),
      ])
      if (networkResp.result && networkResp.data) {
        setInfo(networkResp.data as WalletNetworkInfo)
      } else {
        setInfo(null)
      }
      if (sweepResp.result && sweepResp.data) {
        setSweepEnabled(Boolean(sweepResp.data.enabled))
        setSweepMessage(String(sweepResp.data.message || ''))
      } else {
        setSweepEnabled(false)
        setSweepMessage(
          sweepResp.message || t('wallets.chain.network.sweepUnavailable')
        )
      }
    } catch (e) {
      console.warn('[WalletNetworkPanel] load failed', e)
      setInfo(null)
      setSweepEnabled(false)
      setSweepMessage(t('wallets.chain.network.sweepVerifyFailed'))
    } finally {
      setRefreshing(false)
    }
  }, [chainId, network, t])

  useEffect(() => {
    void load()
  }, [load])

  const title = info?.title || t('wallets.chain.network.title')
  const subtitle = info?.subtitle || t('wallets.chain.network.subtitle')
  const metrics = info?.metrics ?? []

  return (
    <div className={className}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold">{title}</h3>
            {info?.clusterLabel ? (
              <Badge variant="outline" className="font-normal">
                {info.clusterLabel}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled || refreshing}
          onClick={() => void load()}
        >
          {refreshing ? t('wallets.chain.network.refreshing') : t('wallets.chain.network.refresh')}
        </Button>
      </div>

      {sweepEnabled === false && (
        <Alert variant="destructive" className="mb-3">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>{t('wallets.chain.network.monitoringUnavailable')}</AlertTitle>
          <AlertDescription>
            {sweepMessage || t('wallets.chain.network.monitoringDesc')}
          </AlertDescription>
        </Alert>
      )}
      {sweepEnabled === true && (
        <Alert className="mb-3">
          <AlertTitle>{t('wallets.chain.network.monitoringActive')}</AlertTitle>
          <AlertDescription>{t('wallets.chain.network.monitoringActiveDesc')}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.length === 0 ? (
          <Card>
            <CardContent className="px-5 py-5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('wallets.chain.network.status')}
              </p>
              <p className="mt-2 text-lg font-semibold">
                {refreshing ? t('common.loading') : t('wallets.chain.network.unavailable')}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('wallets.chain.network.tapRefresh')}
              </p>
            </CardContent>
          </Card>
        ) : (
          metrics.map((m) => (
            <Card key={m.key}>
              <CardContent className="px-5 py-5">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {m.label}
                </p>
                <p className="mt-2 text-lg font-semibold tabular-nums">{m.value}</p>
                {m.hint ? (
                  <p className="mt-1 text-xs text-muted-foreground">{m.hint}</p>
                ) : null}
                {typeof m.progress === 'number' && Number.isFinite(m.progress) ? (
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{ width: `${Math.min(100, Math.max(0, m.progress))}%` }}
                    />
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
