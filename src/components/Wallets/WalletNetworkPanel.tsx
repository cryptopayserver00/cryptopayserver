import { useCallback, useEffect, useState } from 'react'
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
  const [info, setInfo] = useState<WalletNetworkInfo | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async () => {
    if (!chainId) return
    setRefreshing(true)
    try {
      const response: any = await axios.get(Http.find_network_info, {
        params: {
          chain_id: chainId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })
      if (response.result && response.data) {
        setInfo(response.data as WalletNetworkInfo)
      } else {
        setInfo(null)
      }
    } catch (e) {
      console.warn('[WalletNetworkPanel] load failed', e)
      setInfo(null)
    } finally {
      setRefreshing(false)
    }
  }, [chainId, network])

  useEffect(() => {
    void load()
  }, [load])

  const title = info?.title || 'Network'
  const subtitle = info?.subtitle || 'Live network snapshot'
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
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.length === 0 ? (
          <Card>
            <CardContent className="px-5 py-5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Status
              </p>
              <p className="mt-2 text-lg font-semibold">
                {refreshing ? 'Loading…' : 'Unavailable'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Tap Refresh to try again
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
