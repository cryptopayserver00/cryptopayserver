import { useEffect, useState } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { CURRENCY_SYMBOLS, ORDER_STATUS } from '@/packages/constants'
import { CHAINNAMES } from '@/packages/constants/blockchain'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { FindChainNamesByChains } from '@/utils/web3'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { LoadingBlock } from '@/components/Common/LoadingBlock'

interface RowType {
  orderId: number
  sourceType: string
  fiatAmount: string
  cryptoAmount: string
  chain: CHAINNAMES
  createdDate: string
  expirationDate: string
  orderStatus: string
  escrowStatus: string
}

interface GridType {
  source: 'dashboard' | 'none'
  orderStatus?: string
  orderId?: string
  time?: string
}

const PAGE_SIZE = 10
const DASHBOARD_PAGE_SIZE = 5

function orderStatusBadge(status: string) {
  switch (status) {
    case ORDER_STATUS.Settled:
      return (
        <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-200 hover:bg-emerald-500/20">
          Settled
        </Badge>
      )
    case ORDER_STATUS.Processing:
      return (
        <Badge className="bg-blue-500/10 text-blue-600 border-blue-200 hover:bg-blue-500/20">
          Processing
        </Badge>
      )
    case ORDER_STATUS.Expired:
    case ORDER_STATUS.Invalid:
      return <Badge variant="destructive">{status}</Badge>
    default:
      return <Badge variant="outline">{status || 'Unknown'}</Badge>
  }
}

export default function InvoiceDataGrid(props: GridType) {
  const { source } = props
  const compact = source === 'dashboard'

  const [rows, setRows] = useState<RowType[]>([])
  const [page, setPage] = useState(0)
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

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const init = async (currentNetwork: string, currentStoreId: number) => {
    try {
      setLoading(true)
      if (!currentStoreId) {
        setRows([])
        return
      }

      const response: any = await axios.get(Http.find_invoice_by_store_id, {
        params: {
          store_id: currentStoreId,
          network: currentNetwork === 'mainnet' ? 1 : 2,
          order_status: props.orderStatus,
          order_id: props.orderId ? props.orderId.trim() : '',
          time: props.time,
        },
      })

      if (response.result) {
        setRows(
          (response.data ?? []).map((item: any) => ({
            orderId: item.orderId,
            sourceType: item.sourceType,
            fiatAmount: `${CURRENCY_SYMBOLS[item.currency] ?? ''}${item.amount}`,
            cryptoAmount:
              item.cryptoAmount != null ? `${item.cryptoAmount} ${item.crypto}` : '—',
            chain: FindChainNamesByChains(item.chainId),
            createdDate: item.createdAt ? new Date(item.createdAt).toLocaleString() : '—',
            expirationDate: item.expirationAt
              ? new Date(item.expirationAt).toLocaleString()
              : '—',
            orderStatus: item.orderStatus,
            escrowStatus: String(item.escrowStatus || 'none'),
          }))
        )
      } else {
        setSnackSeverity('error')
        setSnackMessage('Could not load data.')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    init(network, storeId)
    setPage(0)
  }, [network, storeId, props.orderStatus, props.orderId, props.time])

  const displayRows = compact ? rows.slice(0, DASHBOARD_PAGE_SIZE) : rows
  const totalPages = Math.ceil(displayRows.length / PAGE_SIZE)
  const pagedRows = compact
    ? displayRows
    : displayRows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  if (loading && rows.length === 0) {
    return <LoadingBlock label="Loading invoices…" />
  }

  return (
    <div className={loading ? 'w-full space-y-4 opacity-60 pointer-events-none' : 'w-full space-y-4'}>
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Chain</TableHead>
              <TableHead>Status</TableHead>
              {!compact ? <TableHead>Created</TableHead> : null}
              {!compact ? <TableHead>Expires</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedRows.length > 0 ? (
              pagedRows.map((row) => (
                <TableRow
                  key={row.orderId}
                  className="cursor-pointer"
                  onClick={() => {
                    window.location.href = `/payments/invoices/${row.orderId}`
                  }}
                >
                  <TableCell>
                    <div className="space-y-0.5">
                      <div className="font-mono text-xs font-medium">#{row.orderId}</div>
                      {row.sourceType && row.sourceType !== 'Invoice' ? (
                        <div className="text-xs text-muted-foreground">{row.sourceType}</div>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-0.5">
                      <div className="font-mono text-sm font-medium tabular-nums">
                        {row.cryptoAmount}
                      </div>
                      <div className="text-xs text-muted-foreground">{row.fiatAmount}</div>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{row.chain}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {orderStatusBadge(row.orderStatus)}
                      {row.escrowStatus && row.escrowStatus !== 'none' ? (
                        <Badge
                          variant="outline"
                          className="capitalize font-normal border-amber-500/40 text-amber-700 dark:text-amber-400"
                        >
                          {row.escrowStatus}
                        </Badge>
                      ) : null}
                    </div>
                  </TableCell>
                  {!compact ? (
                    <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                      {row.createdDate}
                    </TableCell>
                  ) : null}
                  {!compact ? (
                    <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                      {row.expirationDate}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={compact ? 4 : 6}
                  className="h-24 text-center text-muted-foreground"
                >
                  {compact ? 'No processing invoices' : 'No invoices found'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {source !== 'dashboard' && totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <span className="text-sm text-muted-foreground">
            Page {page + 1} of {totalPages}
          </span>
          <Button
            aria-label="Previous page"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            aria-label="Next page"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={page >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  )
}
