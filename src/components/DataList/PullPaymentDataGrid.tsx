import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  MoreHorizontal,
  Wallet,
} from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { CURRENCY_SYMBOLS, PULL_PAYMENT_STATUS } from '@/packages/constants'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { gridPageOf } from '@/utils/payments-i18n'

interface RowType {
  pullPaymentId: number
  name: string
  amount: string
  createdDate: string
  expirationDate: string
  autoApprove: boolean
  claimCount: number
  accessToken: string
}

interface GridType {
  status: (typeof PULL_PAYMENT_STATUS)[keyof typeof PULL_PAYMENT_STATUS]
}

const PAGE_SIZE = 10

export default function PullPaymentDataGrid(props: GridType) {
  const { t } = useTranslation()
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
    const path = `/pull-payments/${row.pullPaymentId}?t=${encodeURIComponent(row.accessToken || '')}`
    if (typeof window === 'undefined') return path
    return `${window.location.origin}${path}`
  }

  const onClickArchive = async (id: number) => {
    try {
      setArchivingId(id)
      const { promptAccountPassword } = await import('@/utils/wallet-password')
      const accountPassword = await promptAccountPassword(
        'Enter your account password to archive pull payment'
      )
      if (accountPassword === null) return

      const response: any = await axios.put(Http.update_pull_payment_by_id, {
        id,
        pull_payment_status: PULL_PAYMENT_STATUS.Archived,
        account_password: accountPassword,
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('payments.snack.archivedPull'))
        setSnackOpen(true)
        await init(network, storeId, props.status)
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

  const onCopyLink = async (row: RowType) => {
    if (!row.accessToken) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.snack.shareUnavailablePull'))
      setSnackOpen(true)
      return
    }
    await navigator.clipboard.writeText(publicUrl(row))
    setSnackSeverity('success')
    setSnackMessage(t('payments.snack.linkCopiedPull'))
    setSnackOpen(true)
  }

  const init = async (
    network: string,
    storeId: number,
    status: (typeof PULL_PAYMENT_STATUS)[keyof typeof PULL_PAYMENT_STATUS]
  ) => {
    try {
      setLoading(true)
      if (!storeId) {
        setRows([])
        return
      }

      const response: any = await axios.get(Http.find_pull_payment, {
        params: {
          store_id: storeId,
          network: network === 'mainnet' ? 1 : 2,
          pull_payment_status: status,
        },
      })

      if (response.result) {
        setRows(
          (response.data ?? []).map((item: any) => ({
            pullPaymentId: item.pullPaymentId,
            name: item.name,
            amount: `${CURRENCY_SYMBOLS[item.currency] ?? ''}${item.amount}`,
            createdDate: item.createdAt ? new Date(item.createdAt).toLocaleString() : '—',
            expirationDate: item.expirationAt
              ? new Date(item.expirationAt).toLocaleString()
              : '—',
            autoApprove: item.showAutoApproveClaim === 1,
            claimCount: Number(item.refunded) || 0,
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
    if (props.status) {
      init(network, storeId, props.status)
      setPage(0)
    }
  }, [network, storeId, props.status])

  const totalPages = Math.ceil(rows.length / PAGE_SIZE)
  const pagedRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const canArchive =
    props.status === PULL_PAYMENT_STATUS.Active || props.status === PULL_PAYMENT_STATUS.Expired

  const renderActions = (row: RowType) => (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <Button
        size="sm"
        className="h-8 gap-1.5"
        onClick={(e) => {
          e.stopPropagation()
          window.location.href = publicUrl(row)
        }}
      >
        <ExternalLink className="h-3.5 w-3.5" />
        {t('grid.pullPaymentUi.open')}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={archivingId === row.pullPaymentId}
            onClick={(e) => e.stopPropagation()}
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
          <DropdownMenuItem onClick={() => void onCopyLink(row)}>
            <Copy className="mr-2 h-3.5 w-3.5" />
            {t('grid.pullPaymentUi.copyShareLink')}
          </DropdownMenuItem>
          {props.status === PULL_PAYMENT_STATUS.Active ? (
            <DropdownMenuItem
              onClick={() => {
                window.location.href = '/payments/payouts'
              }}
            >
              <Wallet className="mr-2 h-3.5 w-3.5" />
              {t('grid.pullPaymentUi.viewPayouts')}
            </DropdownMenuItem>
          ) : null}
          {canArchive ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setPendingArchive(row)}
              >
                <Archive className="mr-2 h-3.5 w-3.5" />
                {t('grid.pullPaymentUi.archive')}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  if (loading && rows.length === 0) {
    return <LoadingBlock label={t('grid.loading.pullPayments')} />
  }

  return (
    <div className={loading ? 'w-full space-y-4 opacity-60 pointer-events-none' : 'w-full space-y-4'}>
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('grid.pullPaymentLabel')}</TableHead>
              <TableHead>{t('grid.amount')}</TableHead>
              <TableHead>{t('grid.claims')}</TableHead>
              <TableHead>{t('grid.window')}</TableHead>
              <TableHead className="text-right">{t('grid.actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedRows.length > 0 ? (
              pagedRows.map((row) => (
                <TableRow
                  key={row.pullPaymentId}
                  className="cursor-pointer"
                  onClick={() => {
                    window.location.href = publicUrl(row)
                  }}
                >
                  <TableCell>
                    <div className="space-y-1">
                      <div className="font-medium text-sm">{row.name}</div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs text-muted-foreground">
                          #{row.pullPaymentId}
                        </span>
                        {row.autoApprove ? (
                          <Badge variant="secondary" className="font-normal">
                            {t('grid.pullPaymentUi.autoApprove')}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="font-normal">
                            {t('grid.pullPaymentUi.manualApprove')}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="font-medium tabular-nums">{row.amount}</TableCell>
                  <TableCell>
                    <span className="tabular-nums text-sm">{row.claimCount}</span>
                    <span className="text-xs text-muted-foreground"> {t('grid.pullPaymentUi.payoutsSuffix')}</span>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    <div className="space-y-0.5 whitespace-nowrap">
                      <div>{t('grid.pullPaymentUi.windowFrom', { date: row.createdDate })}</div>
                      <div>{t('grid.pullPaymentUi.windowUntil', { date: row.expirationDate })}</div>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">{renderActions(row)}</TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  {t('grid.empty.pullPayments')}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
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
            <AlertDialogTitle>{t('grid.pullPaymentUi.archiveTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('grid.pullPaymentUi.archiveDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archivingId !== null}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={archivingId !== null}
              onClick={(e) => {
                e.preventDefault()
                if (pendingArchive) {
                  onClickArchive(pendingArchive.pullPaymentId).finally(() => setPendingArchive(null))
                }
              }}
            >
              {archivingId !== null ? t('grid.invoiceUi.archiving') : t('grid.pullPaymentUi.archive')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
