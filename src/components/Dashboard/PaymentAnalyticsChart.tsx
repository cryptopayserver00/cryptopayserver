import { useEffect, useMemo, useState } from 'react'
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

const TIME_LABELS: Record<string, string> = {
  [STORE_STAT_TIME_TYPE.WEEK]: 'Week',
  [STORE_STAT_TIME_TYPE.MONTH]: 'Month',
  [STORE_STAT_TIME_TYPE.YEAR]: 'Year',
}

const METRIC_LABELS: Record<string, string> = {
  [STORE_STAT_ITEM_TYPE.DEAL_AMOUNT]: 'Settled volume',
  [STORE_STAT_ITEM_TYPE.TRANSACTION_VOLUME]: 'Invoice count',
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

  const totals = useMemo(() => {
    const sum = chartData.reduce((acc, point) => acc + (Number(point.value) || 0), 0)
    const peak = chartData.reduce((acc, point) => Math.max(acc, Number(point.value) || 0), 0)
    const activeBuckets = chartData.filter((point) => (Number(point.value) || 0) > 0).length
    return { sum, peak, activeBuckets }
  }, [chartData])

  const init = async (
    currentNetwork: string,
    currentStoreId: number,
    time: string,
    item: string
  ) => {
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
            labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
            break
          case STORE_STAT_TIME_TYPE.MONTH:
            labels = Array.from({ length: 30 }, (_, i) => i + 1)
            break
          case STORE_STAT_TIME_TYPE.YEAR:
            labels = [
              'Jan',
              'Feb',
              'Mar',
              'Apr',
              'May',
              'Jun',
              'Jul',
              'Aug',
              'Sep',
              'Oct',
              'Nov',
              'Dec',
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
  }

  useEffect(() => {
    init(network, storeId, timeAlignment, itemAlignment)
  }, [network, storeId, timeAlignment, itemAlignment])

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
            Period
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
                  {TIME_LABELS[value] ?? value}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Metric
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
                  {METRIC_LABELS[value] ?? value}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
          <p className="text-xs text-muted-foreground">Period total</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {formatMetricValue(totals.sum, isVolume)}
          </p>
        </div>
        <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
          <p className="text-xs text-muted-foreground">Peak bucket</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {formatMetricValue(totals.peak, isVolume)}
          </p>
        </div>
        <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
          <p className="text-xs text-muted-foreground">Active buckets</p>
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
          <LoadingBlock label="Loading analytics…" className="h-full" />
        ) : chartData.every((p) => !p.value) ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
            No settled activity in this period yet.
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
                  isVolume ? 'Volume' : 'Invoices',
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
