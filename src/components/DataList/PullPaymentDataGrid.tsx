import { useEffect, useState } from 'react'
import { ExternalLink, Archive, Wallet, ChevronLeft, ChevronRight } from 'lucide-react'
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
import { Button } from '@/components/ui/button'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { PULL_PAYMENT_STATUS } from '@/packages/constants'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'
import { LoadingBlock } from '@/components/Common/LoadingBlock'

interface RowType {
  id: number
  pullPaymentId: number
  name: string
  createdDate: string
  expirationDate: string
  showAutoApproveClaim: string
  refunded: number
  accessToken: string
}

interface GridType {
  status: (typeof PULL_PAYMENT_STATUS)[keyof typeof PULL_PAYMENT_STATUS]
}

const PAGE_SIZE = 10

export default function PullPaymentDataGrid(props: GridType) {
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
        setSnackMessage('Updated successfully!')
        setSnackOpen(true)
        await init(network, storeId, props.status)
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
        const rows: RowType[] = (response.data ?? []).map((item: any, index: number) => ({
          id: index + 1,
          pullPaymentId: item.pullPaymentId,
          name: item.name,
          createdDate: new Date(item.createdAt).toLocaleString(),
          expirationDate: new Date(item.expirationAt).toLocaleString(),
          showAutoApproveClaim: item.showAutoApproveClaim === 1 ? 'True' : 'False',
          refunded: item.refunded,
          accessToken: item.accessToken || '',
        }))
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
    if (props.status) {
      init(network, storeId, props.status)
      setPage(0)
    }
  }, [network, storeId, props.status])

  const totalPages = Math.ceil(rows.length / PAGE_SIZE)
  const pagedRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  const renderActions = (row: RowType) => {
    const viewBtn = (
      <Button
        variant="ghost"
        size="sm"
        className="h-8 gap-1.5"
        onClick={(e: any) => {
          e.stopPropagation()
          window.location.href = `/pull-payments/${row.pullPaymentId}?t=${encodeURIComponent(row.accessToken || '')}`
        }}
      >
        <ExternalLink className="h-3.5 w-3.5" />
        View
      </Button>
    )

    const archiveBtn = (
      <Button
        variant="ghost"
        size="sm"
        className="h-8 gap-1.5 text-muted-foreground"
        disabled={archivingId === row.pullPaymentId}
        onClick={(e: any) => {
          e.stopPropagation()
          setPendingArchive(row)
        }}
      >
        <Archive className="h-3.5 w-3.5" />
        {archivingId === row.pullPaymentId ? 'Archiving...' : 'Archive'}
      </Button>
    )

    switch (props.status) {
      case PULL_PAYMENT_STATUS.Active:
        return (
          <div className="flex flex-wrap items-center justify-end gap-1">
            {viewBtn}
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5"
              onClick={(e: any) => {
                e.stopPropagation()
                window.location.href = '/payments/payouts'
              }}
            >
              <Wallet className="h-3.5 w-3.5" />
              Payouts
            </Button>
            {archiveBtn}
          </div>
        )

      case PULL_PAYMENT_STATUS.Expired:
        return (
          <div className="flex flex-wrap items-center justify-end gap-1">
            {viewBtn}
            {archiveBtn}
          </div>
        )

      case PULL_PAYMENT_STATUS.Archived:
      case PULL_PAYMENT_STATUS.Settled:
      case PULL_PAYMENT_STATUS.Future:
      default:
        return <div className="flex items-center justify-end gap-1">{viewBtn}</div>
    }
  }

  if (loading && rows.length === 0) {
    return <LoadingBlock label="Loading pull payments…" />
  }

  return (
    <div className={loading ? 'w-full space-y-4 opacity-60 pointer-events-none' : 'w-full space-y-4'}>
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[50px]">ID</TableHead>
              <TableHead>Start</TableHead>
              <TableHead>End</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Automatically Approved</TableHead>
              <TableHead>Refunded</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedRows.length > 0 ? (
              pagedRows.map((row) => (
                <TableRow
                  key={row.id}
                  className="cursor-pointer"
                  onClick={() => {
                    window.location.href = `/pull-payments/${row.pullPaymentId}?t=${encodeURIComponent(row.accessToken || '')}`
                  }}
                >
                  <TableCell className="font-medium">{row.id}</TableCell>
                  <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                    {row.createdDate}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                    {row.expirationDate}
                  </TableCell>
                  <TableCell>{row.name}</TableCell>
                  <TableCell>{row.showAutoApproveClaim}</TableCell>
                  <TableCell>{row.refunded}</TableCell>
                  <TableCell className="text-right">{renderActions(row)}</TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                  No pull payments found
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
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
            <AlertDialogTitle>Archive pull payment?</AlertDialogTitle>
            <AlertDialogDescription>
              Archived pull payments stop accepting new claims. Existing payout history remains
              visible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archivingId !== null}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={archivingId !== null}
              onClick={(e) => {
                e.preventDefault()
                if (pendingArchive) {
                  onClickArchive(pendingArchive.pullPaymentId).finally(() => setPendingArchive(null))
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
