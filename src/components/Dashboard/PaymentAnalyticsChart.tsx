import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { STORE_STAT_ITEM_TYPE, STORE_STAT_TIME_TYPE } from '@/packages/constants'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { cn } from '@/lib/utils'

type ChartPoint = {
  label: string | number
  value: number
}

const BAR_COLOR = '#0f766e'
const BAR_MUTED = '#99f6e4'

function formatMetricValue(value: number, isVolume: boolean): string {
  if (!Number.isFinite(value)) return '0'
  if (isVolume) {
    return value.toLocaleString(undefined, {
      maximumFractionDigits: value >= 100 ? 0 : 2,
    })
  }
  return String(Math.round(value))
}

const PaymentAnalyticsChart = () => {
  const { t } = useTranslation()
  const a = 'dashboard.analyticsChart'
  const [chartData, setChartData] = useState<ChartPoint[]>([])
  const [loading, setLoading] = useState(true)
  const [timeAlignment, setTimeAlignment] = useState<string>(STORE_STAT_TIME_TYPE.WEEK)
  const [itemAlignment, setItemAlignment] = useState<string>(STORE_STAT_ITEM_TYPE.DEAL_AMOUNT)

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

  const isVolume = itemAlignment === STORE_STAT_ITEM_TYPE.DEAL_AMOUNT

  const timeLabels = useMemo(
    () => ({
      [STORE_STAT_TIME_TYPE.WEEK]: t(`${a}.week`),
      [STORE_STAT_TIME_TYPE.MONTH]: t(`${a}.month`),
      [STORE_STAT_TIME_TYPE.YEAR]: t(`${a}.year`),
    }),
    [t]
  )

  const metricLabels = useMemo(
    () => ({
      [STORE_STAT_ITEM_TYPE.DEAL_AMOUNT]: t(`${a}.settledVolume`),
      [STORE_STAT_ITEM_TYPE.TRANSACTION_VOLUME]: t(`${a}.invoiceCount`),
    }),
    [t]
  )

  const totals = useMemo(() => {
    const sum = chartData.reduce((acc, point) => acc + (Number(point.value) || 0), 0)
    const peak = chartData.reduce((acc, point) => Math.max(acc, Number(point.value) || 0), 0)
    const activeBuckets = chartData.filter((point) => (Number(point.value) || 0) > 0).length
    return { sum, peak, activeBuckets }
  }, [chartData])

  const init = useCallback(
    async (currentNetwork: string, currentStoreId: number, time: string, item: string) => {
      try {
        setLoading(true)
        if (!currentStoreId) {
          setChartData([])
          return
        }

        const response: any = await axios.get(Http.find_store_stat, {
          params: {
            id: currentStoreId,
            network: currentNetwork === 'mainnet' ? 1 : 2,
            time,
            item,
          },
        })

        if (response.result) {
          let labels: (string | number)[] = []

          switch (time) {
            case STORE_STAT_TIME_TYPE.WEEK:
              labels = [
                t(`${a}.weekdays.mon`),
                t(`${a}.weekdays.tue`),
                t(`${a}.weekdays.wed`),
                t(`${a}.weekdays.thu`),
                t(`${a}.weekdays.fri`),
                t(`${a}.weekdays.sat`),
                t(`${a}.weekdays.sun`),
              ]
              break
            case STORE_STAT_TIME_TYPE.MONTH:
              labels = Array.from({ length: 30 }, (_, i) => i + 1)
              break
            case STORE_STAT_TIME_TYPE.YEAR:
              labels = [
                t(`${a}.months.jan`),
                t(`${a}.months.feb`),
                t(`${a}.months.mar`),
                t(`${a}.months.apr`),
                t(`${a}.months.may`),
                t(`${a}.months.jun`),
                t(`${a}.months.jul`),
                t(`${a}.months.aug`),
                t(`${a}.months.sep`),
                t(`${a}.months.oct`),
                t(`${a}.months.nov`),
                t(`${a}.months.dec`),
              ]
              break
          }

          const data: ChartPoint[] = labels.map((label, index) => ({
            label,
            value: Number(response.data?.[index] ?? 0) || 0,
          }))

          setChartData(data)
        }
      } catch (e) {
        setSnackSeverity('error')
        setSnackMessage(getApiErrorMessage(e))
        setSnackOpen(true)
        console.error(e)
      } finally {
        setLoading(false)
      }
    },
    [setSnackSeverity, setSnackMessage, setSnackOpen, t]
  )

  useEffect(() => {
    init(network, storeId, timeAlignment, itemAlignment)
  }, [network, storeId, timeAlignment, itemAlignment, init])

  const xInterval =
    timeAlignment === STORE_STAT_TIME_TYPE.MONTH
      ? 4
      : timeAlignment === STORE_STAT_TIME_TYPE.YEAR
        ? 0
        : 0

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t(`${a}.period`)}
          </p>
          <RadioGroup
            value={timeAlignment}
            onValueChange={setTimeAlignment}
            className="flex flex-wrap gap-2"
          >
            {Object.entries(STORE_STAT_TIME_TYPE).map(([key, value]) => (
              <div key={key} className="flex items-center">
                <RadioGroupItem value={value} id={`time-${key}`} className="peer sr-only" />
                <Label
                  htmlFor={`time-${key}`}
                  className="cursor-pointer rounded-md border px-3 py-1.5 text-sm font-normal text-muted-foreground transition-colors peer-data-[state=checked]:border-teal-700 peer-data-[state=checked]:bg-teal-700 peer-data-[state=checked]:text-white"
                >
                  {timeLabels[value] ?? value}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t(`${a}.metric`)}
          </p>
          <RadioGroup
            value={itemAlignment}
            onValueChange={setItemAlignment}
            className="flex flex-wrap gap-2"
          >
            {Object.entries(STORE_STAT_ITEM_TYPE).map(([key, value]) => (
              <div key={key} className="flex items-center">
                <RadioGroupItem value={value} id={`item-${key}`} className="peer sr-only" />
                <Label
                  htmlFor={`item-${key}`}
                  className="cursor-pointer rounded-md border px-3 py-1.5 text-sm font-normal text-muted-foreground transition-colors peer-data-[state=checked]:border-teal-700 peer-data-[state=checked]:bg-teal-700 peer-data-[state=checked]:text-white"
                >
                  {metricLabels[value] ?? value}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
          <p className="text-xs text-muted-foreground">{t(`${a}.periodTotal`)}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {formatMetricValue(totals.sum, isVolume)}
          </p>
        </div>
        <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
          <p className="text-xs text-muted-foreground">{t(`${a}.peakBucket`)}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {formatMetricValue(totals.peak, isVolume)}
          </p>
        </div>
        <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
          <p className="text-xs text-muted-foreground">{t(`${a}.activeBuckets`)}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {totals.activeBuckets}
            <span className="ml-1 text-sm font-normal text-muted-foreground">
              / {chartData.length || 0}
            </span>
          </p>
        </div>
      </div>

      <div className={cn('h-[280px] w-full', loading && chartData.length > 0 && 'opacity-60')}>
        {loading && chartData.length === 0 ? (
          <LoadingBlock label={t(`${a}.loading`)} className="h-full" />
        ) : chartData.every((p) => !p.value) ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
            {t(`${a}.empty`)}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                interval={xInterval}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                width={48}
                tickFormatter={(v) => formatMetricValue(Number(v), isVolume)}
                allowDecimals={!isVolume ? false : undefined}
              />
              <Tooltip
                cursor={{ fill: '#f1f5f9' }}
                contentStyle={{
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                  background: '#ffffff',
                  color: '#0f172a',
                  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                }}
                labelStyle={{ color: '#64748b', marginBottom: 4 }}
                formatter={(value) => [
                  formatMetricValue(Number(value ?? 0), isVolume),
                  isVolume ? t(`${a}.tooltipVolume`) : t(`${a}.tooltipInvoices`),
                ]}
              />
              <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={42}>
                {chartData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={entry.value > 0 ? BAR_COLOR : BAR_MUTED}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}

export default PaymentAnalyticsChart
