import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import axios from '@/utils/http/axios'

type UsageRange = '7d' | '28d' | 'month'
type UsageSourceFilter = 'all' | 'platform' | 'byok'

type UsageReport = {
  range: UsageRange
  source: UsageSourceFilter
  periodKey: string
  totals: {
    requests: number
    successRequests: number
    errorRequests: number
    deniedRequests: number
    promptTokens: number
    completionTokens: number
    totalTokens: number
    successRate: number | null
  }
  days: Array<{
    date: string
    requests: number
    successRequests: number
    errorRequests: number
    totalTokens: number
  }>
  byKind: Array<{ key: string; requests: number; totalTokens: number }>
  byOutcome: Array<{ key: string; requests: number; totalTokens: number }>
  topStores?: Array<{ storeId: number; storeName: string; requests: number; totalTokens: number }>
  recent: Array<{
    id: number
    storeId: number
    storeName?: string
    source: string
    requestKind: string
    model: string
    promptTokens: number
    completionTokens: number
    totalTokens: number
    outcome: string
    errorCode: string | null
    createdAt: string
  }>
  quota?: {
    requestLimit: number
    tokenLimit: number
    requestsRemaining: number | null
    tokensRemaining: number | null
  }
  monthUsage?: { requests: number; tokens: number }
  platformRequestLimit?: number
  platformTokenLimit?: number
}

function formatCount(value: number): string {
  return new Intl.NumberFormat().format(value || 0)
}

function Meter({ used, limit, label }: { used: number; limit: number; label: string }) {
  const unlimited = limit <= 0
  const pct = unlimited ? 0 : Math.min(100, Math.round((used / Math.max(limit, 1)) * 100))
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <span>
          {formatCount(used)}
          {unlimited ? '' : ` / ${formatCount(limit)}`}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full ${pct >= 90 ? 'bg-amber-500' : 'bg-primary'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export default function UsageDashboard({
  endpoint,
  storeId,
  admin = false,
}: {
  endpoint: string
  storeId?: number | null
  admin?: boolean
}) {
  const { t } = useTranslation()
  const [range, setRange] = useState<UsageRange>('28d')
  const [source, setSource] = useState<UsageSourceFilter>(admin ? 'platform' : 'all')
  const [loading, setLoading] = useState(false)
  const [report, setReport] = useState<UsageReport | null>(null)

  const load = useCallback(async () => {
    if (!admin && !storeId) return
    setLoading(true)
    try {
      const resp: any = await axios.get(endpoint, {
        params: {
          range,
          source,
          ...(storeId ? { store_id: storeId } : {}),
        },
      })
      if (resp?.result) setReport(resp.data as UsageReport)
      else setReport(null)
    } catch {
      setReport(null)
    } finally {
      setLoading(false)
    }
  }, [admin, endpoint, range, source, storeId])

  useEffect(() => {
    void load()
  }, [load])

  const chartData = useMemo(
    () =>
      (report?.days || []).map((day) => ({
        ...day,
        label: day.date.slice(5),
      })),
    [report]
  )

  const monthRequests = report?.monthUsage?.requests ?? 0
  const monthTokens = report?.monthUsage?.tokens ?? 0

  return (
    <Card>
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>{admin ? t('aiUsage.adminTitle') : t('aiUsage.title')}</CardTitle>
          <CardDescription>{t('aiUsage.desc')}</CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={range} onValueChange={(value) => setRange(value as UsageRange)}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">{t('aiUsage.range7d')}</SelectItem>
              <SelectItem value="28d">{t('aiUsage.range28d')}</SelectItem>
              <SelectItem value="month">{t('aiUsage.rangeMonth')}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={source} onValueChange={(value) => setSource(value as UsageSourceFilter)}>
            <SelectTrigger className="w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('aiUsage.sourceAll')}</SelectItem>
              <SelectItem value="platform">{t('aiUsage.sourcePlatform')}</SelectItem>
              <SelectItem value="byok">{t('aiUsage.sourceByok')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading && !report ? (
          <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
        ) : !report ? (
          <p className="text-sm text-muted-foreground">{t('aiUsage.loadFailed')}</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">{t('aiUsage.totalRequests')}</p>
                <p className="mt-1 text-2xl font-semibold">{formatCount(report.totals.requests)}</p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">{t('aiUsage.inputTokens')}</p>
                <p className="mt-1 text-2xl font-semibold">{formatCount(report.totals.promptTokens)}</p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">{t('aiUsage.outputTokens')}</p>
                <p className="mt-1 text-2xl font-semibold">{formatCount(report.totals.completionTokens)}</p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">{t('aiUsage.errors')}</p>
                <p className="mt-1 text-2xl font-semibold">
                  {formatCount(report.totals.errorRequests + report.totals.deniedRequests)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {report.totals.successRate == null
                    ? t('aiUsage.noRequests')
                    : t('aiUsage.successRate', { rate: report.totals.successRate })}
                </p>
              </div>
            </div>

            {(report.quota || admin) && (
              <div className="grid gap-4 md:grid-cols-2">
                {report.quota && (
                  <>
                    <Meter
                      used={
                        report.quota.requestLimit > 0 && report.quota.requestsRemaining != null
                          ? report.quota.requestLimit - report.quota.requestsRemaining
                          : 0
                      }
                      limit={report.quota.requestLimit}
                      label={t('aiUsage.monthRequests')}
                    />
                    <Meter
                      used={
                        report.quota.tokenLimit > 0 && report.quota.tokensRemaining != null
                          ? report.quota.tokenLimit - report.quota.tokensRemaining
                          : 0
                      }
                      limit={report.quota.tokenLimit}
                      label={t('aiUsage.monthTokens')}
                    />
                  </>
                )}
                {admin && (
                  <>
                    <Meter
                      used={monthRequests}
                      limit={report.platformRequestLimit || 0}
                      label={t('aiUsage.platformMonthRequests')}
                    />
                    <Meter
                      used={monthTokens}
                      limit={report.platformTokenLimit || 0}
                      label={t('aiUsage.platformMonthTokens')}
                    />
                  </>
                )}
              </div>
            )}

            <div>
              <p className="mb-2 text-sm font-medium">{t('aiUsage.dailyRequests')}</p>
              <div className="h-[240px] w-full">
                {chartData.every((point) => point.requests === 0) ? (
                  <div className="flex h-full items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                    {t('aiUsage.empty')}
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                      <Tooltip />
                      <Bar dataKey="successRequests" stackId="req" fill="#0f766e" name={t('aiUsage.success')} />
                      <Bar dataKey="errorRequests" stackId="req" fill="#d97706" name={t('aiUsage.failed')} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-sm font-medium">{t('aiUsage.byFeature')}</p>
                <div className="space-y-2">
                  {report.byKind.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t('aiUsage.empty')}</p>
                  ) : (
                    report.byKind.map((row) => (
                      <div key={row.key} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                        <span>{t(`aiUsage.kind.${row.key}`, { defaultValue: row.key })}</span>
                        <span className="text-muted-foreground">
                          {formatCount(row.requests)} · {formatCount(row.totalTokens)} tok
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
              {admin && (
                <div>
                  <p className="mb-2 text-sm font-medium">{t('aiUsage.topStores')}</p>
                  <div className="space-y-2">
                    {(report.topStores || []).length === 0 ? (
                      <p className="text-sm text-muted-foreground">{t('aiUsage.empty')}</p>
                    ) : (
                      (report.topStores || []).map((row) => (
                        <div key={row.storeId} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                          <span>
                            #{row.storeId} {row.storeName}
                          </span>
                          <span className="text-muted-foreground">
                            {formatCount(row.requests)} · {formatCount(row.totalTokens)} tok
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div>
              <p className="mb-2 text-sm font-medium">{t('aiUsage.recent')}</p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('aiUsage.time')}</TableHead>
                    {admin && <TableHead>{t('aiUsage.store')}</TableHead>}
                    <TableHead>{t('aiUsage.feature')}</TableHead>
                    <TableHead>{t('aiUsage.model')}</TableHead>
                    <TableHead>{t('aiUsage.tokens')}</TableHead>
                    <TableHead>{t('aiUsage.outcome')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.recent.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={admin ? 6 : 5} className="text-muted-foreground">
                        {t('aiUsage.empty')}
                      </TableCell>
                    </TableRow>
                  ) : (
                    report.recent.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="whitespace-nowrap text-xs">
                          {new Date(row.createdAt).toLocaleString()}
                        </TableCell>
                        {admin && (
                          <TableCell className="text-sm">
                            #{row.storeId}
                            {row.storeName ? ` ${row.storeName}` : ''}
                          </TableCell>
                        )}
                        <TableCell className="text-sm">
                          {t(`aiUsage.kind.${row.requestKind}`, { defaultValue: row.requestKind })}
                          <div className="text-xs text-muted-foreground">{row.source}</div>
                        </TableCell>
                        <TableCell className="text-xs">{row.model}</TableCell>
                        <TableCell className="text-xs">
                          {formatCount(row.promptTokens)} / {formatCount(row.completionTokens)}
                        </TableCell>
                        <TableCell>
                          <Badge variant={row.outcome === 'success' ? 'secondary' : 'outline'}>
                            {row.outcome}
                            {row.errorCode ? ` · ${row.errorCode}` : ''}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
