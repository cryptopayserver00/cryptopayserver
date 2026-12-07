import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Eye, RefreshCw } from 'lucide-react'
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
import { Input } from '@/components/ui/input'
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
import {
  AUDIT_CATEGORY,
  AUDIT_CATEGORY_LABELS,
} from '@/packages/constants'

type AuditRow = {
  id: number
  actorUserId: number | null
  actorEmail: string | null
  action: string
  actionLabel: string
  category: string
  categoryLabel: string
  resourceType: string | null
  resourceId: string | null
  outcome: string
  ip: string | null
  summary: string | null
  metadata: unknown
  createdAt: string
}

const PAGE_SIZE = 20
const ALL_CATEGORIES = 'all'

function formatTime(value: string | null | undefined) {
  if (!value) return '—'
  try {
    return new Date(value).toLocaleString()
  } catch {
    return String(value)
  }
}

function outcomeBadge(outcome: string) {
  if (outcome === 'success') return <Badge variant="default">Success</Badge>
  if (outcome === 'failure') return <Badge variant="destructive">Failure</Badge>
  if (outcome === 'denied') return <Badge variant="secondary">Denied</Badge>
  return <Badge variant="outline">{outcome}</Badge>
}

function formatMetadata(metadata: unknown) {
  if (metadata == null) return null
  if (typeof metadata === 'string') return metadata
  try {
    return JSON.stringify(metadata, null, 2)
  } catch {
    return String(metadata)
  }
}

export const AuditLog = () => {
  const [rows, setRows] = useState<AuditRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [category, setCategory] = useState(ALL_CATEGORIES)
  const [actor, setActor] = useState('')
  const [actorQuery, setActorQuery] = useState('')
  const [detail, setDetail] = useState<AuditRow | null>(null)

  const { userId } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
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

  const load = useCallback(async () => {
    if (!storeId || !userId) return
    setLoading(true)
    try {
      const response: any = await axios.get(Http.find_operation_audit_logs, {
        params: {
          store_id: storeId,
          user_id: userId,
          page,
          page_size: PAGE_SIZE,
          ...(category !== ALL_CATEGORIES ? { category } : {}),
          ...(actorQuery ? { actor: actorQuery } : {}),
        },
      })
      if (response.result) {
        setRows(response.data?.items || [])
        setTotal(Number(response.data?.total) || 0)
      } else {
        setRows([])
        setTotal(0)
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Failed to load audit log')
        setSnackOpen(true)
      }
    } catch (e) {
      setRows([])
      setTotal(0)
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setLoading(false)
    }
  }, [storeId, userId, page, category, actorQuery, setSnackSeverity, setSnackMessage, setSnackOpen])

  useEffect(() => {
    void load()
  }, [load])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Audit log</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Store-scoped history of sensitive actions: wallet keys, payouts, team and role changes.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">Category</p>
            <Select
              value={category}
              onValueChange={(v) => {
                setPage(1)
                setCategory(v)
              }}
            >
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_CATEGORIES}>All categories</SelectItem>
                {Object.values(AUDIT_CATEGORY).map((id) => (
                  <SelectItem key={id} value={id}>
                    {AUDIT_CATEGORY_LABELS[id] || id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">Actor email / id</p>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                setPage(1)
                setActorQuery(actor.trim())
              }}
            >
              <Input
                value={actor}
                onChange={(e) => setActor(e.target.value)}
                placeholder="Filter by actor"
                className="w-[220px]"
              />
              <Button type="submit" variant="secondary">
                Filter
              </Button>
            </form>
          </div>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[160px]">When</TableHead>
              <TableHead>Action</TableHead>
              <TableHead className="hidden md:table-cell">Actor</TableHead>
              <TableHead className="hidden lg:table-cell">Category</TableHead>
              <TableHead className="w-[90px]">Outcome</TableHead>
              <TableHead className="w-[70px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  {loading ? 'Loading…' : 'No audit events yet.'}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="align-top text-xs text-muted-foreground">
                    {formatTime(row.createdAt)}
                  </TableCell>
                  <TableCell className="align-top">
                    <p className="text-sm font-medium">{row.actionLabel}</p>
                    {row.summary ? (
                      <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">{row.summary}</p>
                    ) : null}
                  </TableCell>
                  <TableCell className="hidden align-top text-sm md:table-cell">
                    {row.actorEmail || (row.actorUserId ? `#${row.actorUserId}` : '—')}
                  </TableCell>
                  <TableCell className="hidden align-top text-sm lg:table-cell">
                    {row.categoryLabel}
                  </TableCell>
                  <TableCell className="align-top">{outcomeBadge(row.outcome)}</TableCell>
                  <TableCell className="align-top">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="View details"
                      onClick={() => setDetail(row)}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <p>
          {total} event{total === 1 ? '' : 's'}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span>
            {page} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {detail ? (
        <Dialog open onOpenChange={(next) => !next && setDetail(null)}>
          <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{detail.actionLabel}</DialogTitle>
              <DialogDescription>Audit event #{detail.id}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Outcome</span>
                {outcomeBadge(detail.outcome)}
              </div>
              <div>
                <p className="text-muted-foreground">When</p>
                <p>{formatTime(detail.createdAt)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Actor</p>
                <p>
                  {detail.actorEmail || '—'}
                  {detail.actorUserId ? ` (user #${detail.actorUserId})` : ''}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-muted-foreground">Category</p>
                  <p>{detail.categoryLabel}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Action id</p>
                  <p className="font-mono text-xs break-all">{detail.action}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Resource</p>
                  <p className="font-mono text-xs break-all">
                    {detail.resourceType || '—'}
                    {detail.resourceId ? ` #${detail.resourceId}` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">IP</p>
                  <p className="font-mono text-xs">{detail.ip || '—'}</p>
                </div>
              </div>
              {detail.summary ? (
                <div>
                  <p className="text-muted-foreground">Summary</p>
                  <p>{detail.summary}</p>
                </div>
              ) : null}
              {formatMetadata(detail.metadata) ? (
                <div>
                  <p className="text-muted-foreground">Metadata</p>
                  <pre className="mt-1 max-h-48 overflow-auto rounded-md bg-muted p-2 text-xs whitespace-pre-wrap break-words">
                    {formatMetadata(detail.metadata)}
                  </pre>
                </div>
              ) : null}
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  )
}

export default AuditLog
