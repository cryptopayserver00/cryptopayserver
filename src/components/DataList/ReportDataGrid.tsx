import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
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
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { CURRENCY_SYMBOLS, ORDER_STATUS, REPORT_STATUS } from '@/packages/constants'
import { FindChainNamesByChains } from '@/utils/web3'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { RowType } from '@/components/Payments/Reporting'
import { useShallow } from 'zustand/react/shallow'
import { LoadingBlock } from '@/components/Common/LoadingBlock'

interface GridType {
  startDate: number
  endDate: number
  status: (typeof REPORT_STATUS)[keyof typeof REPORT_STATUS]
  rows: RowType[]
  setRows: (rows: RowType[]) => void
}

const PAGE_SIZE = 10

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
      return <Badge variant="outline">{status || '—'}</Badge>
  }
}

export default function ReportDataGrid(props: GridType) {
  const { startDate, endDate, status, rows, setRows } = props
  const [open, setOpen] = useState(false)
  const [selectedValue, setSelectedValue] = useState<RowType>()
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

  const onClickRow = (row: RowType) => {
    setSelectedValue(row)
    setOpen(true)
  }

  const init = async (
    storeId: number,
    network: string,
    startDate: number,
    endDate: number,
    status: string
  ) => {
    try {
      setLoading(true)
      if (!storeId) {
        setRows([])
        return
      }

      const response: any = await axios.get(Http.find_report, {
        params: {
          store_id: storeId,
          network: network === 'mainnet' ? 1 : 2,
          start_date: startDate,
          end_date: endDate,
          status: status,
        },
      })

      if (response.result) {
        setRows(
          (response.data ?? []).map((item: any, index: number) => ({
            id: index + 1,
            storeName: item.storeName,
            sourceType: item.sourceType,
            orderId: item.orderId,
            chainId: item.chainId,
            chain: FindChainNamesByChains(item.chainId),
            cryptoAmount:
              item.cryptoAmount != null ? `${item.cryptoAmount} ${item.crypto}` : '—',
            fiatAmount: `${CURRENCY_SYMBOLS[item.currency] ?? ''}${item.amount}`,
            rate: item.rate,
            description: item.description,
            metadata: item.metadata,
            buyerEmail: item.buyerEmail,
            orderStatus: item.orderStatus,
            paymentMethod: item.paymentMethod,
            createdDate: item.createdAt ? new Date(item.createdAt).toLocaleString() : '—',
            expirationDate: item.expirationAt
              ? new Date(item.expirationAt).toLocaleString()
              : '—',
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
    init(storeId, network, startDate, endDate, status)
    setPage(0)
  }, [storeId, network, startDate, endDate, status])

  const totalPages = Math.ceil(rows.length / PAGE_SIZE)
  const pagedRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  if (loading && (!rows || rows.length === 0)) {
    return <LoadingBlock label="Loading report…" />
  }

  if (!rows || rows.length === 0) {
    return (
      <div className="rounded-md border px-4 py-12 text-center">
        <p className="text-sm font-medium">No invoices in this range</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Adjust status or dates, then export when rows appear.
        </p>
      </div>
    )
  }

  return (
    <div className="w-full space-y-4">
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Chain</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedRows.map((row) => (
              <TableRow
                key={row.orderId}
                className="cursor-pointer"
                onClick={() => onClickRow(row)}
              >
                <TableCell className="font-mono text-xs font-medium">#{row.orderId}</TableCell>
                <TableCell>
                  <div className="space-y-0.5">
                    <div className="font-mono text-sm font-medium tabular-nums">
                      {row.cryptoAmount}
                    </div>
                    <div className="text-xs text-muted-foreground">{row.fiatAmount}</div>
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap">{row.chain}</TableCell>
                <TableCell>{orderStatusBadge(row.orderStatus)}</TableCell>
                <TableCell className="text-sm">{row.sourceType || '—'}</TableCell>
                <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                  {row.createdDate}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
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

      <ReportDetailDialog
        row={selectedValue as RowType}
        open={open}
        onClose={() => setOpen(false)}
      />
    </div>
  )
}

function DetailRow({
  label,
  value,
  bold,
}: {
  label: string
  value?: string | number | null
  bold?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className="text-sm text-muted-foreground shrink-0">{label}</span>
      <span className={`text-sm text-right break-all ${bold ? 'font-semibold' : ''}`}>
        {value == null || value === '' ? '—' : value}
      </span>
    </div>
  )
}

function ReportDetailDialog({
  open,
  row,
  onClose,
}: {
  open: boolean
  row: RowType
  onClose: () => void
}) {
  if (!row) return null

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Invoice #{row.orderId}</DialogTitle>
        </DialogHeader>

        <div className="space-y-0.5 pt-2">
          <DetailRow label="Source" value={row.sourceType} />
          <DetailRow label="Chain" value={row.chain} />
          <DetailRow label="Status" value={row.orderStatus} bold />
          <Separator className="my-2" />
          <DetailRow label="Crypto" value={row.cryptoAmount} bold />
          <DetailRow label="Fiat" value={row.fiatAmount} bold />
          <DetailRow label="Rate" value={row.rate} />
          <Separator className="my-2" />
          <DetailRow label="Buyer email" value={row.buyerEmail} />
          <DetailRow label="Payment method" value={row.paymentMethod} />
          <DetailRow label="Description" value={row.description} />
          <DetailRow label="Metadata" value={row.metadata} />
          <Separator className="my-2" />
          <DetailRow label="Created" value={row.createdDate} />
          <DetailRow label="Expires" value={row.expirationDate} />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button asChild>
            <Link href={`/payments/invoices/${row.orderId}`}>
              Open invoice
              <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
