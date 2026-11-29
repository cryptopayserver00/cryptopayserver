import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import { CURRENCY_SYMBOLS } from '@/packages/constants'
import { CHAINNAMES } from '@/packages/constants/blockchain'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { FindChainNamesByChains } from '@/utils/web3'
import { formatBlockchainTime } from '@/utils/invoice-format'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { SensitiveValue } from '@/components/Common/SensitiveValue'

interface RowType {
  id: number
  chain: CHAINNAMES
  orderId: number
  sourceType: string
  fiatAmount: string
  cryptoAmount: string
  createdDate: string
  expirationDate: string
  blockTime: string
  orderStatus: string
}

interface GridType {
  source: 'dashboard' | 'none'
  orderStatus?: string
  orderId?: string
  time?: string
}

const PAGE_SIZE = 10
const DASHBOARD_PAGE_SIZE = 5

export default function InvoiceDataGrid(props: GridType) {
  const { t } = useTranslation('')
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
        const rows: RowType[] = (response.data ?? []).map((item: any, index: number) => ({
          id: index + 1,
          orderId: item.orderId,
          sourceType: item.sourceType,
          // API already formats fiat/crypto at correct precision — do not re-truncate.
          fiatAmount: `${CURRENCY_SYMBOLS[item.currency] ?? ''}${item.amount}`,
          cryptoAmount:
            item.cryptoAmount != null ? `${item.cryptoAmount} ${item.crypto}` : '—',
          chain: FindChainNamesByChains(item.chainId),
          createdDate: item.createdAt ? new Date(item.createdAt).toLocaleString() : '—',
          expirationDate: item.expirationAt
            ? new Date(item.expirationAt).toLocaleString()
            : '—',
          blockTime: formatBlockchainTime(item.blockTimestamp),
          orderStatus: item.orderStatus,
        }))
        setRows(rows)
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

  const statusVariant = (status: string) => {
    const s = status?.toLowerCase() ?? ''
    if (s.includes('paid') || s.includes('complete') || s.includes('success')) return 'default'
    if (s.includes('pending') || s.includes('await')) return 'secondary'
    if (s.includes('expire') || s.includes('fail') || s.includes('cancel')) return 'destructive'
    return 'outline'
  }

  if (loading && rows.length === 0) {
    return <LoadingBlock label="Loading invoices…" />
  }

  return (
    <div className={loading ? 'w-full space-y-4 opacity-60 pointer-events-none' : 'w-full space-y-4'}>
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {!compact ? <TableHead className="w-[60px]">ID</TableHead> : null}
              <TableHead>{t('Order Id')}</TableHead>
              <TableHead>{t('Fiat Amount')}</TableHead>
              <TableHead>{t('Chain')}</TableHead>
              <TableHead>{t('Crypto Amount')}</TableHead>
              {!compact ? <TableHead>{t('Source Type')}</TableHead> : null}
              <TableHead>{t('Order Status')}</TableHead>
              <TableHead>{t('Created Date')}</TableHead>
              {!compact ? <TableHead>{t('Expiration Date')}</TableHead> : null}
              {!compact ? <TableHead>{t('Block Time')}</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedRows.length > 0 ? (
              pagedRows.map((row) => (
                <TableRow
                  key={row.id}
                  className="cursor-pointer"
                  onClick={() => {
                    window.location.href = `/payments/invoices/${row.orderId}`
                  }}
                >
                  {!compact ? <TableCell className="font-medium">{row.id}</TableCell> : null}
                  <TableCell className="font-mono text-xs">{row.orderId}</TableCell>
                  <TableCell>{row.fiatAmount}</TableCell>
                  <TableCell>{row.chain}</TableCell>
                  <TableCell className="font-mono text-xs">{row.cryptoAmount}</TableCell>
                  {!compact ? <TableCell>{row.sourceType}</TableCell> : null}
                  <TableCell>
                    <Badge variant={statusVariant(row.orderStatus)}>{row.orderStatus}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">{row.createdDate}</TableCell>
                  {!compact ? (
                    <TableCell className="text-muted-foreground text-sm">
                      {row.expirationDate}
                    </TableCell>
                  ) : null}
                  {!compact ? (
                    <TableCell className="text-muted-foreground text-sm">{row.blockTime}</TableCell>
                  ) : null}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={compact ? 6 : 10}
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
