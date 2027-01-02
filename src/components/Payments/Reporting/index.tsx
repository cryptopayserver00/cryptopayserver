import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, Sparkles } from 'lucide-react'
import dayjs from 'dayjs'
import Papa from 'papaparse'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PageHeader, PageShell } from '@/components/Layout/PageHeader'

import { REPORT_STATUS } from '@/packages/constants'
import ReportDataGrid from '@/components/DataList/ReportDataGrid'
import { CHAINNAMES } from '@/packages/constants/blockchain'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'
import { tPaymentLabel } from '@/utils/payments-i18n'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'

export interface RowType {
  id: number
  storeName: string
  orderId: number
  chainId: number
  chain: CHAINNAMES
  sourceType: string
  fiatAmount: string
  cryptoAmount: string
  rate: number
  description: string
  metadata: string
  buyerEmail: string
  orderStatus: string
  paymentMethod: string
  createdDate: string
  expirationDate: string
}

const formatForDateTimeInput = (date: Date | dayjs.Dayjs) => {
  return dayjs(date).format('YYYY-MM-DDTHH:mm')
}

/** Stable CSV columns / headers for Excel-friendly export. */
const CSV_COLUMNS: { key: keyof RowType; header: string }[] = [
  { key: 'id', header: 'ID' },
  { key: 'storeName', header: 'Store Name' },
  { key: 'orderId', header: 'Order Id' },
  { key: 'fiatAmount', header: 'Fiat Amount' },
  { key: 'chain', header: 'Chain' },
  { key: 'cryptoAmount', header: 'Crypto Amount' },
  { key: 'rate', header: 'Rate' },
  { key: 'sourceType', header: 'Source Type' },
  { key: 'orderStatus', header: 'Order Status' },
  { key: 'paymentMethod', header: 'Payment Method' },
  { key: 'buyerEmail', header: 'Buyer Email' },
  { key: 'description', header: 'Description' },
  { key: 'metadata', header: 'Metadata' },
  { key: 'createdDate', header: 'Created Date' },
  { key: 'expirationDate', header: 'Expiration Date' },
]

function downloadReportCsv(rows: RowType[], filename: string) {
  const data = rows.map((row) => {
    const out: Record<string, string | number> = {}
    for (const col of CSV_COLUMNS) {
      const v = row[col.key]
      out[col.header] = v == null ? '' : (v as string | number)
    }
    return out
  })

  const csv = Papa.unparse(data, {
    columns: CSV_COLUMNS.map((c) => c.header),
  })

  // BOM so Excel opens UTF-8 correctly (currency symbols, etc.).
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

const Reporting = () => {
  const { t } = useTranslation()
  const [reportStatus, setReportStatus] = useState<string>(REPORT_STATUS.All)

  const [startDateStr, setStartDateStr] = useState<string>(
    formatForDateTimeInput(dayjs().add(-30, 'day'))
  )
  const [endDateStr, setEndDateStr] = useState<string>(formatForDateTimeInput(dayjs()))

  const [rows, setRows] = useState<RowType[]>([])
  const [summary, setSummary] = useState('')
  const [summarizing, setSummarizing] = useState(false)
  const { storeId } = useStorePresistStore(useShallow((state) => ({ storeId: state.storeId })))
  const { network } = useUserPresistStore(useShallow((state) => ({ network: state.network })))

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const onClickSummarize = async () => {
    if (!storeId) return
    setSummarizing(true)
    try {
      const resp: any = await axios.post(Http.ai_report_summary, {
        store_id: storeId,
        network: network === 'mainnet' ? 1 : 2,
        start_date: new Date(startDateStr).getTime(),
        end_date: new Date(endDateStr).getTime(),
        status: reportStatus,
      })
      if (resp?.result) {
        setSummary(String(resp.data?.summary || ''))
      } else {
        setSnackSeverity('error')
        setSnackMessage(resp?.message || t('payments.reporting.summaryFailed'))
        setSnackOpen(true)
      }
    } catch (e: any) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e, t('payments.reporting.summaryFailed')))
      setSnackOpen(true)
    } finally {
      setSummarizing(false)
    }
  }

  const onClickExport = () => {
    if (!rows.length) {
      setSnackSeverity('warning')
      setSnackMessage(t('payments.reporting.noRowsToExport'))
      setSnackOpen(true)
      return
    }

    try {
      downloadReportCsv(rows, `report-${dayjs().format('YYYYMMDD-HHmm')}.csv`)
      setSnackSeverity('success')
      setSnackMessage(t('payments.reporting.exportedRows', { count: rows.length }))
      setSnackOpen(true)
    } catch (e) {
      console.error(e)
      setSnackSeverity('error')
      setSnackMessage(t('payments.reporting.exportFailed'))
      setSnackOpen(true)
    }
  }

  return (
    <PageShell>
      <PageHeader
        title={t('payments.reporting.title')}
        description={t('payments.reporting.description')}
        actions={
          <>
          <Button
            onClick={() => void onClickSummarize()}
            variant="outline"
            className="gap-1.5"
            disabled={summarizing}
          >
            <Sparkles className="h-4 w-4" />
            {summarizing ? t('payments.reporting.summarizing') : t('payments.reporting.summarize')}
          </Button>
          <Button
            onClick={onClickExport}
            variant="outline"
            className="gap-1.5"
            disabled={rows.length === 0}
            title={
              rows.length === 0
                ? t('payments.reporting.noDataToExport')
                : t('payments.reporting.exportTitle', { count: rows.length })
            }
          >
            <Download className="h-4 w-4" />
            {rows.length > 0
              ? t('payments.reporting.exportCsvCount', { count: rows.length })
              : t('payments.reporting.exportCsv')}
          </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 items-end gap-4 rounded-lg border bg-card p-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label>{t('payments.filters.status')}</Label>
          <Select value={reportStatus} onValueChange={(val) => setReportStatus(val)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REPORT_STATUS &&
                Object.entries(REPORT_STATUS).map(([key, value]) => (
                  <SelectItem key={key} value={value}>
                    {tPaymentLabel(t, value)}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>{t('payments.filters.startDate')}</Label>
          <Input
            type="datetime-local"
            value={startDateStr}
            onChange={(e) => setStartDateStr(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label>{t('payments.filters.endDate')}</Label>
          <Input
            type="datetime-local"
            value={endDateStr}
            onChange={(e) => setEndDateStr(e.target.value)}
          />
        </div>
      </div>

      {summary ? (
        <div className="whitespace-pre-wrap rounded-lg border bg-card p-4 text-sm">{summary}</div>
      ) : null}

      <ReportDataGrid
        status={reportStatus}
        startDate={new Date(startDateStr).getTime()}
        endDate={new Date(endDateStr).getTime()}
        rows={rows}
        setRows={setRows}
      />
    </PageShell>
  )
}

export default Reporting
