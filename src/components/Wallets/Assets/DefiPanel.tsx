import { useCallback, useEffect, useState } from 'react'
import { ExternalLink, Landmark, Loader2, RefreshCw } from 'lucide-react'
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
import { FormatCryptoDisplay } from '@/utils/number'
import { GetBlockchainAddressUrlByChainIds } from '@/utils/web3'
import { CHAINS } from '@/packages/constants/blockchain'
import { useSnackPresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'
import { useHideSensitiveInfo } from '@/hooks/useHideSensitiveInfo'

type DefiPosition = {
  protocol: string
  category: string
  symbol: string
  name: string
  tokenAddress: string
  balance: string
  decimals: number
}

type Props = {
  walletId: number
  storeId: number
  chainId: number
  network: string
  chainName: string
}

function categoryLabel(category: string) {
  switch (category) {
    case 'liquid_staking':
      return 'Liquid staking'
    case 'lending':
      return 'Lending'
    case 'lp':
      return 'LP'
    case 'yield':
      return 'Yield'
    default:
      return category
  }
}

export default function DefiPanel({ walletId, storeId, chainId, network, chainName }: Props) {
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<DefiPosition[]>([])
  const [supported, setSupported] = useState(true)
  const [note, setNote] = useState<string>()

  const { amount } = useHideSensitiveInfo()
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
      const response: any = await axios.get(Http.find_wallet_defi_positions, {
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
        setSnackMessage(response.message || 'Could not load DeFi positions')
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
  }, [walletId, storeId, chainId, network, setSnackSeverity, setSnackMessage, setSnackOpen])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">DeFi</h2>
          <p className="text-sm text-muted-foreground">
            Registered receipt-token positions on {chainName} (liquid staking, lending, …).
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()} className="gap-1.5">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Scanning DeFi positions…
        </div>
      ) : !supported ? (
        <EmptyState title="Not supported on this network" description={note || ''} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No DeFi positions found"
          description={note || 'No registered receipt-token balances for this address.'}
        />
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Protocol</TableHead>
                <TableHead>Position</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead className="w-[80px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((row) => (
                <TableRow key={`${row.tokenAddress}-${row.symbol}`}>
                  <TableCell className="font-medium">{row.protocol}</TableCell>
                  <TableCell>
                    <div>
                      <p className="font-medium">{row.symbol}</p>
                      <p className="text-xs text-muted-foreground">{row.name}</p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{categoryLabel(row.category)}</Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm">
                    {amount(FormatCryptoDisplay(row.balance, { decimals: Math.min(row.decimals, 8) }))}{' '}
                    {row.symbol}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                      <a
                        href={GetBlockchainAddressUrlByChainIds(
                          network === 'mainnet',
                          chainId as CHAINS,
                          row.tokenAddress
                        )}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Open token"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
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
        <Landmark className="h-5 w-5 text-muted-foreground" />
      </div>
      <p className="font-medium">{title}</p>
      {description ? <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p> : null}
    </div>
  )
}
