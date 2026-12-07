import { useCallback, useEffect, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  Eye,
} from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'

type DeliveryRow = {
  id: number
  webhookSettingId: number | null
  event: string
  payloadUrl: string
  deliveryStatus: string
  attempts: number
  lastError: string | null
  nextRetryAt: string | null
  deliveredAt: string | null
  createdAt: string
  canRetry: boolean
}

type Detail = DeliveryRow & {
  payloadPreview?: unknown
}

const PAGE_SIZE = 15

function statusBadge(status: string) {
  if (status === 'delivered') return <Badge variant="default">Delivered</Badge>
  if (status === 'failed') return <Badge variant="destructive">Failed</Badge>
  if (status === 'pending') return <Badge variant="secondary">Pending</Badge>
  return <Badge variant="outline">{status}</Badge>
}

function formatTime(value: string | null | undefined) {
  if (!value) return '—'
  try {
    return new Date(value).toLocaleString()
  } catch {
    return String(value)
  }
}

function formatPayload(preview: unknown) {
  if (preview == null) return null
  if (typeof preview === 'string') return preview
  try {
    return JSON.stringify(preview, null, 2)
  } catch {
    return String(preview)
  }
}

type DetailDialogProps = {
  detail: Detail | null
  loading: boolean
  retrying: boolean
  onClose: () => void
  onRetry: () => void
}

function DeliveryDetailDialog({
  detail,
  loading,
  retrying,
  onClose,
  onRetry,
}: DetailDialogProps) {
  // Match TransactionDataGrid: Dialog only exists while a row is selected.
  if (!detail) return null

  const payloadText = formatPayload(detail.payloadPreview)

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Delivery #{detail.id}</DialogTitle>
          <DialogDescription>Outbound webhook attempt details</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Status</span>
            {statusBadge(detail.deliveryStatus)}
          </div>
          <div>
            <p className="text-muted-foreground">Event</p>
            <p className="font-mono text-xs break-all">{detail.event}</p>
          </div>
          <div>
            <p className="text-muted-foreground">URL</p>
            <p className="break-all font-mono text-xs">{detail.payloadUrl}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-muted-foreground">Attempts</p>
              <p>{detail.attempts}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Created</p>
              <p className="text-xs">{formatTime(detail.createdAt)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Next retry</p>
              <p className="text-xs">{formatTime(detail.nextRetryAt)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Delivered</p>
              <p className="text-xs">{formatTime(detail.deliveredAt)}</p>
            </div>
          </div>
          {detail.lastError ? (
            <div>
              <p className="text-muted-foreground">Last error</p>
              <pre className="mt-1 max-h-32 overflow-auto rounded-md bg-muted p-2 text-xs whitespace-pre-wrap break-words">
                {detail.lastError}
              </pre>
            </div>
          ) : null}
          <div>
            <p className="text-muted-foreground">
              Payload preview{loading ? ' (loading…)' : ''}
            </p>
            {payloadText == null && loading ? (
              <p className="mt-1 text-xs text-muted-foreground">Fetching payload…</p>
            ) : payloadText == null ? (
              <p className="mt-1 text-xs text-muted-foreground">No payload stored</p>
            ) : (
              <pre className="mt-1 max-h-48 overflow-auto rounded-md bg-muted p-2 text-xs whitespace-pre-wrap break-words">
                {payloadText}
              </pre>
            )}
          </div>
          {detail.canRetry ? (
            <Button type="button" className="w-full" disabled={retrying} onClick={onRetry}>
              <RotateCcw className="mr-2 h-4 w-4" />
              {retrying ? 'Retrying…' : 'Retry now'}
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default function WebhookDeliveryHistory() {
  const [rows, setRows] = useState<DeliveryRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const [retryingId, setRetryingId] = useState<number | null>(null)
  const [detail, setDetail] = useState<Detail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const { userId } = useUserPresistStore(useShallow((s) => ({ userId: s.userId })))
  const { storeId } = useStorePresistStore(useShallow((s) => ({ storeId: s.storeId })))
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((s) => ({
      setSnackSeverity: s.setSnackSeverity,
      setSnackMessage: s.setSnackMessage,
      setSnackOpen: s.setSnackOpen,
    }))
  )

  const load = useCallback(async () => {
    try {
      if (!storeId || !userId) {
        setRows([])
        setTotal(0)
        return
      }
      setLoading(true)
      const response: any = await axios.get(Http.find_webhook_deliveries, {
        params: {
          store_id: storeId,
          user_id: userId,
          page,
          page_size: PAGE_SIZE,
          ...(statusFilter !== 'all' ? { delivery_status: statusFilter } : {}),
        },
      })
      if (response.result && response.data) {
        setRows(response.data.items || [])
        setTotal(Number(response.data.total) || 0)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Could not load deliveries')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setLoading(false)
    }
  }, [storeId, userId, page, statusFilter, setSnackSeverity, setSnackMessage, setSnackOpen])

  useEffect(() => {
    load()
  }, [load])

  const onRetry = async (row: DeliveryRow) => {
    try {
      setRetryingId(row.id)
      const response: any = await axios.post(Http.retry_webhook_delivery, {
        id: row.id,
        store_id: storeId,
        user_id: userId,
      })
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage('Delivery succeeded')
        setSnackOpen(true)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Retry failed')
        setSnackOpen(true)
      }
      await load()
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setRetryingId(null)
    }
  }

  const closeDetail = () => {
    setDetail(null)
    setDetailLoading(false)
  }

  const onOpenDetail = (row: DeliveryRow) => {
    // Seed immediately so Dialog mounts with content (TxDialog pattern).
    setDetail({ ...row })
    setDetailLoading(true)

    void (async () => {
      const openedId = row.id
      try {
        const response: any = await axios.get(Http.find_webhook_delivery_by_id, {
          params: {
            id: row.id,
            store_id: storeId,
            user_id: userId,
          },
        })
        // Ignore stale responses if the user already closed / opened another row.
        setDetail((current) => {
          if (!current || current.id !== openedId) return current
          if (response.result && response.data) return response.data
          return current
        })
        if (!(response.result && response.data)) {
          setSnackSeverity('error')
          setSnackMessage(response.message || 'Could not load delivery details')
          setSnackOpen(true)
        }
      } catch (e) {
        setSnackSeverity('error')
        setSnackMessage(getApiErrorMessage(e))
        setSnackOpen(true)
      } finally {
        setDetailLoading(false)
      }
    })()
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-lg font-medium text-foreground">Delivery history</h4>
          <p className="text-sm text-muted-foreground">
            Outbound webhook attempts for this store. Failed rows can be retried manually.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={statusFilter}
            onValueChange={(val) => {
              setPage(1)
              setStatusFilter(val)
            }}
          >
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="delivered">Delivered</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" size="icon" onClick={() => load()} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[110px]">Status</TableHead>
              <TableHead>Event</TableHead>
              <TableHead>URL</TableHead>
              <TableHead className="w-[80px]">Tries</TableHead>
              <TableHead className="w-[170px]">Created</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length > 0 ? (
              rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{statusBadge(row.deliveryStatus)}</TableCell>
                  <TableCell className="font-mono text-xs">{row.event}</TableCell>
                  <TableCell className="max-w-[220px] truncate font-mono text-xs" title={row.payloadUrl}>
                    {row.payloadUrl}
                  </TableCell>
                  <TableCell>{row.attempts}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatTime(row.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1.5"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          // Defer past the originating click so Radix doesn't treat it as outside-dismiss.
                          window.setTimeout(() => onOpenDetail(row), 0)
                        }}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Details
                      </Button>
                      {row.canRetry ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 gap-1.5"
                          disabled={retryingId === row.id}
                          onClick={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            void onRetry(row)
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {retryingId === row.id ? 'Retrying…' : 'Retry'}
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  {loading ? 'Loading deliveries…' : 'No webhook deliveries yet'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center justify-end gap-2">
          <span className="text-sm text-muted-foreground">
            Page {page} of {totalPages} · {total} total
          </span>
          <Button
            type="button"
            aria-label="Previous page"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            aria-label="Next page"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      ) : null}

      <DeliveryDetailDialog
        detail={detail}
        loading={detailLoading}
        retrying={retryingId === detail?.id}
        onClose={closeDetail}
        onRetry={async () => {
          if (!detail) return
          await onRetry(detail)
          closeDetail()
        }}
      />
    </div>
  )
}
