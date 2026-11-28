import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Archive, ExternalLink } from 'lucide-react'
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

interface RowType {
  id: number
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

export default function PaymentRequestDataGrid(props: GridType) {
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

  const onClickView = (row: RowType) => {
    window.location.href = `/payment-requests/${row.paymentRequestId}?t=${encodeURIComponent(row.accessToken || '')}`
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
        setSnackMessage('Updated successfully!')
        setSnackOpen(true)
        await init(storeId, network, props.paymentRequestStatus, props.paymentRequestId)
      } else {
        setSnackSeverity('error')
        setSnackMessage('Update failed!')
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
        const rows: RowType[] = (response.data ?? []).map((item: any, index: number) => {
          let expiry = 'No Expiry'
          if (item.expirationAt) {
            expiry = new Date(item.expirationAt).toLocaleString()
          }
          return {
            id: index + 1,
            itemId: item.id,
            paymentRequestId: item.paymentRequestId,
            amount: CURRENCY_SYMBOLS[item.currency] + item.amount,
            title: item.title,
            expirationDate: expiry,
            status: item.paymentRequestStatus,
            accessToken: item.accessToken || '',
          }
        })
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
    init(storeId, network, props.paymentRequestStatus, props.paymentRequestId)
    setPage(0)
  }, [storeId, network, props.paymentRequestStatus, props.paymentRequestId])

  const displayRows = source === 'dashboard' ? rows.slice(0, PAGE_SIZE) : rows

  const totalPages = Math.ceil(displayRows.length / PAGE_SIZE)
  const pagedRows =
    source === 'dashboard'
      ? displayRows
      : displayRows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  const statusVariant = (status: string) => {
    const s = status?.toLowerCase() ?? ''
    if (s.includes('archive')) return 'secondary'
    if (s.includes('pending') || s.includes('active')) return 'default'
    if (s.includes('expire') || s.includes('cancel')) return 'destructive'
    return 'outline'
  }

  if (loading && rows.length === 0) {
    return <LoadingBlock label="Loading payment requests…" />
  }

  return (
    <div className={loading ? 'w-full space-y-4 opacity-60 pointer-events-none' : 'w-full space-y-4'}>
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[60px]">ID</TableHead>
              <TableHead>Payment Request Id</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Expiry</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedRows.length > 0 ? (
              pagedRows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.id}</TableCell>
                  <TableCell className="font-mono text-xs">{row.paymentRequestId}</TableCell>
                  <TableCell>{row.title}</TableCell>
                  <TableCell>{row.amount}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(row.status)}>{row.status}</Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {row.expirationDate}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="gap-1.5 h-8"
                        onClick={(e: any) => {
                          e.stopPropagation()
                          onClickView(row)
                        }}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        View
                      </Button>
                      {row.status !== PAYMENT_REQUEST_STATUS.Archived && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5 h-8 text-muted-foreground"
                          disabled={archivingId === row.itemId}
                          onClick={(e: any) => {
                            e.stopPropagation()
                            setPendingArchive(row)
                          }}
                        >
                          <Archive className="h-3.5 w-3.5" />
                          {archivingId === row.itemId ? 'Archiving...' : 'Archive'}
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                  No payment requests found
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

      <AlertDialog
        open={pendingArchive !== null}
        onOpenChange={(open) => {
          if (!open && archivingId === null) setPendingArchive(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive payment request?</AlertDialogTitle>
            <AlertDialogDescription>
              Archived payment requests stop accepting new payments. You can still view history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archivingId !== null}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={archivingId !== null}
              onClick={(e) => {
                e.preventDefault()
                if (pendingArchive) {
                  onClickArchive(pendingArchive).finally(() => setPendingArchive(null))
                }
              }}
            >
              {archivingId !== null ? 'Archiving...' : 'Archive'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
