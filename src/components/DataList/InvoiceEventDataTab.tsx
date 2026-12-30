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
import { useSnackPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'

interface RowType {
  id: number
  date: string
  message: string
}

export function InvoiceEventDataTab(params: { orderId: number; refreshKey?: number }) {
  const { orderId, refreshKey } = params
  const { t } = useTranslation()

  const [rows, setRows] = useState<RowType[]>([])

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const getEvent = async () => {
    if (orderId && orderId > 0) {
      try {
        const response: any = await axios.get(Http.find_invoice_event_by_order_id, {
          params: {
            order_id: orderId,
          },
        })

        if (response.result) {
          const rows: RowType[] = (response.data || []).map((item: any, index: number) => ({
            id: index + 1,
            date: new Date(item.createdAt).toLocaleString(),
            message: item.message,
          }))
          setRows(rows)
        } else {
          setSnackSeverity('error')
          setSnackMessage(t('common.loadFailed'))
          setSnackOpen(true)
        }
      } catch (e) {
        setSnackSeverity('error')
        setSnackMessage(getApiErrorMessage(e))
        setSnackOpen(true)
        console.error(e)
      }
    }
  }

  useEffect(() => {
    getEvent()
  }, [orderId, refreshKey])

  return (
    <div className="rounded-md border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[220px]">{t('payments.invoiceEvents.date')}</TableHead>
            <TableHead>{t('payments.invoiceEvents.message')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length > 0 ? (
            rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                  {row.date}
                </TableCell>
                <TableCell className="whitespace-pre-wrap break-words text-sm">{row.message}</TableCell>
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={2} className="h-24 text-center text-muted-foreground">
                {t('payments.invoiceEvents.noEvents')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}
