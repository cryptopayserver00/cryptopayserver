import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import { AUDIT_CATEGORY } from '@/packages/constants'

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
  const { t } = useTranslation()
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
        setSnackMessage(response.message || t('settings.auditLog.failedToLoad'))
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
  }, [storeId, userId, page, category, actorQuery, setSnackSeverity, setSnackMessage, setSnackOpen, t])

  const outcomeBadge = (outcome: string) => {
    const label =
      outcome === 'success' || outcome === 'failure' || outcome === 'denied'
        ? t(`settings.auditLog.outcomes.${outcome}`)
        : outcome
    if (outcome === 'success') return <Badge variant="default">{label}</Badge>
    if (outcome === 'failure') return <Badge variant="destructive">{label}</Badge>
    if (outcome === 'denied') return <Badge variant="secondary">{label}</Badge>
    return <Badge variant="outline">{label}</Badge>
  }

  const categoryLabel = (categoryId: string, fallback?: string) =>
    t(`settings.auditLog.categories.${categoryId}`, { defaultValue: fallback || categoryId })

  useEffect(() => {
    void load()
  }, [load])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">{t('settings.auditLog.title')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('settings.auditLog.description')}</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">{t('settings.shared.category')}</p>
            <Select
              value={category}
              onValueChange={(v) => {
                setPage(1)
                setCategory(v)
              }}
            >
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder={t('settings.auditLog.allCategories')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_CATEGORIES}>{t('settings.auditLog.allCategories')}</SelectItem>
                {Object.values(AUDIT_CATEGORY).map((id) => (
                  <SelectItem key={id} value={id}>
                    {categoryLabel(id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">{t('settings.auditLog.actorFilterLabel')}</p>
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
                placeholder={t('settings.auditLog.actorFilterPlaceholder')}
                className="w-[220px]"
              />
              <Button type="submit" variant="secondary">
                {t('settings.shared.filter')}
              </Button>
            </form>
          </div>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('settings.shared.refresh')}
        </Button>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[160px]">{t('settings.shared.when')}</TableHead>
              <TableHead>{t('settings.auditLog.action')}</TableHead>
              <TableHead className="hidden md:table-cell">{t('settings.shared.actor')}</TableHead>
              <TableHead className="hidden lg:table-cell">{t('settings.shared.category')}</TableHead>
              <TableHead className="w-[90px]">{t('settings.shared.outcome')}</TableHead>
              <TableHead className="w-[70px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  {loading ? t('settings.shared.loading') : t('settings.auditLog.empty')}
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
                    {categoryLabel(row.category, row.categoryLabel)}
                  </TableCell>
                  <TableCell className="align-top">{outcomeBadge(row.outcome)}</TableCell>
                  <TableCell className="align-top">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('settings.shared.viewDetails')}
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
        <p>{t('settings.auditLog.eventsTotal', { count: total })}</p>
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
          <span>{t('settings.auditLog.pageOf', { page, totalPages })}</span>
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
              <DialogDescription>
                {t('settings.auditLog.detailTitle', { id: detail.id })}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">{t('settings.shared.outcome')}</span>
                {outcomeBadge(detail.outcome)}
              </div>
              <div>
                <p className="text-muted-foreground">{t('settings.shared.when')}</p>
                <p>{formatTime(detail.createdAt)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">{t('settings.shared.actor')}</p>
                <p>
                  {detail.actorEmail || '—'}
                  {detail.actorUserId
                    ? t('settings.auditLog.actorUserSuffix', { userId: detail.actorUserId })
                    : ''}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-muted-foreground">{t('settings.shared.category')}</p>
                  <p>{categoryLabel(detail.category, detail.categoryLabel)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">{t('settings.shared.actionId')}</p>
                  <p className="font-mono text-xs break-all">{detail.action}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">{t('settings.shared.resource')}</p>
                  <p className="font-mono text-xs break-all">
                    {detail.resourceType || '—'}
                    {detail.resourceId ? ` #${detail.resourceId}` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">{t('settings.shared.ip')}</p>
                  <p className="font-mono text-xs">{detail.ip || '—'}</p>
                </div>
              </div>
              {detail.summary ? (
                <div>
                  <p className="text-muted-foreground">{t('settings.shared.summary')}</p>
                  <p>{detail.summary}</p>
                </div>
              ) : null}
              {formatMetadata(detail.metadata) ? (
                <div>
                  <p className="text-muted-foreground">{t('settings.shared.metadata')}</p>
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
