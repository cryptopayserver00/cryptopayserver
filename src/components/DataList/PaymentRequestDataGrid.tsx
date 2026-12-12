import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Archive, ChevronLeft, ChevronRight, Copy, ExternalLink, MoreHorizontal } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
import { CURRENCY_SYMBOLS, PAYMENT_REQUEST_STATUS } from '@/packages/constants'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { gridPageOf } from '@/utils/payments-i18n'

interface RowType {
  itemId: number
  paymentRequestId: number
  title: string
  amount: string
  expirationDate: string
  status: string
  accessToken: string
}

interface GridType {
  source: 'dashboard' | 'none'
  paymentRequestStatus?: string
  paymentRequestId?: string
}

const PAGE_SIZE = 10

function statusBadge(status: string) {
  const s = status?.toLowerCase() ?? ''
  if (s.includes('settled') || s.includes('paid')) {
    return (
      <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-200 hover:bg-emerald-500/20">
        {status}
      </Badge>
    )
  }
  if (s.includes('pending')) {
    return (
      <Badge className="bg-blue-500/10 text-blue-600 border-blue-200 hover:bg-blue-500/20">
        {status}
      </Badge>
    )
  }
  if (s.includes('archive')) return <Badge variant="secondary">{status}</Badge>
  if (s.includes('expire') || s.includes('cancel')) return <Badge variant="destructive">{status}</Badge>
  return <Badge variant="outline">{status}</Badge>
}

export default function PaymentRequestDataGrid(props: GridType) {
  const { t } = useTranslation()
  const { source } = props

  const [rows, setRows] = useState<RowType[]>([])
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [archivingId, setArchivingId] = useState<number | null>(null)
  const [pendingArchive, setPendingArchive] = useState<RowType | null>(null)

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

  const publicUrl = (row: RowType) => {
    const path = `/payment-requests/${row.paymentRequestId}?t=${encodeURIComponent(row.accessToken || '')}`
    if (typeof window === 'undefined') return path
    return `${window.location.origin}${path}`
  }

  const onClickView = (row: RowType) => {
    window.location.href = publicUrl(row)
  }

  const onCopyLink = async (row: RowType) => {
    if (!row.accessToken) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.snack.shareUnavailableRequest'))
      setSnackOpen(true)
      return
    }
    await navigator.clipboard.writeText(publicUrl(row))
    setSnackSeverity('success')
    setSnackMessage(t('payments.snack.linkCopiedRequest'))
    setSnackOpen(true)
  }

  const onClickArchive = async (row: RowType) => {
    try {
      setArchivingId(row.itemId)
      const response: any = await axios.put(Http.update_payment_request_by_id, {
        id: row.itemId,
        payment_request_status: PAYMENT_REQUEST_STATUS.Archived,
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('payments.snack.archivedRequest'))
        setSnackOpen(true)
        await init(storeId, network, props.paymentRequestStatus, props.paymentRequestId)
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('payments.snack.updateFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setArchivingId(null)
    }
  }

  const init = async (
    storeId: number,
    network: string,
    paymentRequestStatus?: string,
    paymentRequestId?: string
  ) => {
    try {
      setLoading(true)
      if (!storeId) {
        setRows([])
        return
      }

      const response: any = await axios.get(Http.find_payment_request, {
        params: {
          store_id: storeId,
          network: network === 'mainnet' ? 1 : 2,
          payment_request_status: paymentRequestStatus,
          payment_request_id: paymentRequestId ? paymentRequestId.trim() : '',
        },
      })

      if (response.result) {
        setRows(
          (response.data ?? []).map((item: any) => ({
            itemId: item.id,
            paymentRequestId: item.paymentRequestId,
            amount: `${CURRENCY_SYMBOLS[item.currency] ?? ''}${item.amount}`,
            title: item.title,
            expirationDate: item.expirationAt
              ? new Date(item.expirationAt).toLocaleString()
              : t('grid.noExpiry'),
            status: item.paymentRequestStatus,
            accessToken: item.accessToken || '',
          }))
        )
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('grid.couldNotLoad'))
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
    init(storeId, network, props.paymentRequestStatus, props.paymentRequestId)
    setPage(0)
  }, [storeId, network, props.paymentRequestStatus, props.paymentRequestId])

  const displayRows = source === 'dashboard' ? rows.slice(0, PAGE_SIZE) : rows
  const totalPages = Math.ceil(displayRows.length / PAGE_SIZE)
  const pagedRows =
    source === 'dashboard'
      ? displayRows
      : displayRows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  if (loading && rows.length === 0) {
    return <LoadingBlock label={t('grid.loading.paymentRequests')} />
  }

  return (
    <div className={loading ? 'w-full space-y-4 opacity-60 pointer-events-none' : 'w-full space-y-4'}>
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('grid.request')}</TableHead>
              <TableHead>{t('grid.amount')}</TableHead>
              <TableHead>{t('grid.status')}</TableHead>
              <TableHead>{t('grid.expires')}</TableHead>
              <TableHead className="text-right">{t('grid.actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedRows.length > 0 ? (
              pagedRows.map((row) => (
                <TableRow key={row.paymentRequestId}>
                  <TableCell>
                    <div className="space-y-0.5">
                      <div className="font-medium text-sm">{row.title || t('grid.untitled')}</div>
                      <div className="font-mono text-xs text-muted-foreground">
                        #{row.paymentRequestId}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="font-medium tabular-nums">{row.amount}</TableCell>
                  <TableCell>{statusBadge(row.status)}</TableCell>
                  <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                    {row.expirationDate}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        size="sm"
                        className="h-8 gap-1.5"
                        onClick={() => onClickView(row)}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {t('grid.invoiceUi.open')}
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8"
                            disabled={archivingId === row.itemId}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => void onCopyLink(row)}>
                            <Copy className="mr-2 h-3.5 w-3.5" />
                            {t('grid.invoiceUi.copyShareLink')}
                          </DropdownMenuItem>
                          {row.status !== PAYMENT_REQUEST_STATUS.Archived ? (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setPendingArchive(row)}
                              >
                                <Archive className="mr-2 h-3.5 w-3.5" />
                                {t('grid.invoiceUi.archive')}
                              </DropdownMenuItem>
                            </>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  {t('grid.empty.paymentRequests')}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {source !== 'dashboard' && totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <span className="text-sm text-muted-foreground">
            {gridPageOf(t, page + 1, totalPages)}
          </span>
          <Button
            aria-label={t('grid.pagination.previousPage')}
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            aria-label={t('grid.pagination.nextPage')}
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

      <AlertDialog
        open={pendingArchive !== null}
        onOpenChange={(open) => {
          if (!open && archivingId === null) setPendingArchive(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('grid.invoiceUi.archiveTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('grid.invoiceUi.archiveDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archivingId !== null}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={archivingId !== null}
              onClick={(e) => {
                e.preventDefault()
                if (pendingArchive) {
                  onClickArchive(pendingArchive).finally(() => setPendingArchive(null))
                }
              }}
            >
              {archivingId !== null ? t('grid.invoiceUi.archiving') : t('grid.invoiceUi.archive')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
