import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, RefreshCw, Wallet } from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
  useWalletPresistStore,
} from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { GetImgSrcByCrypto } from '@/utils/qrcode'
import { COINS } from '@/packages/constants/blockchain'
import { OmitMiddleString } from '@/utils/strings'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'

type BalanceRow = {
  chainId: number
  chainName: string
  coin: string
  amount: string
  fiatBalance: string
  price: string
  twentyFourHChange: string
  address: string
}

type SummaryResponse = {
  rows: BalanceRow[]
  totalBalance: string
  currency: string
  currencySymbol: string
}

export default function WalletBalancesCard() {
  const [data, setData] = useState<SummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)

  const { network } = useUserPresistStore(
    useShallow((state) => ({
      network: state.network,
    }))
  )

  const { storeId } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
    }))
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

  const load = async () => {
    try {
      setLoading(true)
      if (!walletId || !storeId) {
        setData(null)
        return
      }

      const response: any = await axios.get(Http.find_wallet_balances_summary, {
        params: {
          wallet_id: walletId,
          store_id: storeId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })

      if (response.result) {
        setData(response.data)
      } else {
        setData(null)
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Could not load balances')
        setSnackOpen(true)
      }
    } catch (e) {
      setData(null)
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [walletId, storeId, network])

  const rows = data?.rows ?? []
  const symbol = data?.currencySymbol ?? '$'

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-4">
        <div>
          <CardTitle className="text-base">Wallet balances</CardTitle>
          <CardDescription className="mt-1">
            On-chain balances for this store&apos;s payment addresses
            {data ? (
              <span className="ml-1 font-medium text-foreground">
                · {symbol}
                {data.totalBalance} total
              </span>
            ) : null}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={loading}
            onClick={() => void load()}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Refresh
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href="/wallets/assets">
              Assets
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading && !data ? (
          <LoadingBlock label="Loading wallet balances…" />
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-10 text-center">
            <Wallet className="h-5 w-5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              No non-zero balances on configured payment addresses.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-1">
              <Link href="/wallets">Open wallets</Link>
            </Button>
          </div>
        ) : (
          <div
            className={cn(
              'rounded-md border overflow-x-auto',
              loading && 'opacity-60 pointer-events-none'
            )}
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Asset</TableHead>
                  <TableHead>Chain</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead className="text-right">Fiat</TableHead>
                  <TableHead className="text-right">24h</TableHead>
                  <TableHead>Address</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const change = Number(row.twentyFourHChange)
                  const isPositive = change >= 0
                  const iconSrc = GetImgSrcByCrypto(row.coin as COINS)
                  return (
                    <TableRow key={`${row.chainId}-${row.coin}-${row.address}`}>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          {iconSrc ? (
                            <Image
                              src={iconSrc.toString()}
                              alt={row.coin}
                              width={20}
                              height={20}
                              className="h-5 w-5 rounded-full"
                            />
                          ) : null}
                          <span className="font-semibold">{row.coin}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{row.chainName}</TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {row.amount}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {symbol}
                        {row.fiatBalance}
                      </TableCell>
                      <TableCell className="text-right">
                        <span
                          className={cn(
                            'font-semibold tabular-nums',
                            isPositive
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          )}
                        >
                          {`${change.toFixed(2)}%`}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {OmitMiddleString(row.address, 6)}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
