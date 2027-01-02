import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  ExternalLink,
  MoreHorizontal,
  Send,
  X,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { CURRENCY_SYMBOLS, PAYOUT_SOURCE_TYPE, PAYOUT_STATUS } from '@/packages/constants'
import { CHAINS } from '@/packages/constants/blockchain'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { BigIsPositive } from '@/utils/number'
import {
  FindChainNamesByChains,
  GetBlockchainTxUrlByChainIds,
} from '@/utils/web3'
import { OmitMiddleString } from '@/utils/strings'
import { useShallow } from 'zustand/react/shallow'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { SensitiveValue } from '@/components/Common/SensitiveValue'
import { gridPageOf, tPayoutSourceLabel } from '@/utils/payments-i18n'

interface RowType {
  id: number
  chainId: number
  network: number
  payoutId: number
  address: string
  createdDate: string
  crypto: string
  cryptoAmount: string | null
  fiatAmount: string
  sourceType: string
  externalPaymentId: number
  chainName: string
  transaction: string
}

interface GridType {
  status: (typeof PAYOUT_STATUS)[keyof typeof PAYOUT_STATUS]
  /** Called after a Tron multisig proposal is created so the page can refresh the proposals panel. */
  onMultisigProposed?: () => void
}

const PAGE_SIZE = 10

const ESCROW_SOURCES = new Set<string>([
  PAYOUT_SOURCE_TYPE.EscrowPlatform,
  PAYOUT_SOURCE_TYPE.EscrowBeneficiary,
  PAYOUT_SOURCE_TYPE.EscrowRefund,
])

export default function PayoutDataGrid(props: GridType) {
  const { t } = useTranslation()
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

  const [rows, setRows] = useState<RowType[]>([])
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingId, setLoadingId] = useState<number | null>(null)
  const [pendingCancel, setPendingCancel] = useState<RowType | null>(null)
  const [pendingApprove, setPendingApprove] = useState<RowType | null>(null)
  const [pendingReject, setPendingReject] = useState<RowType | null>(null)
  const [markPaidRow, setMarkPaidRow] = useState<RowType | null>(null)
  const [markPaidTx, setMarkPaidTx] = useState('')
  const [markPaidAmount, setMarkPaidAmount] = useState('')
  const [multisigChainIds, setMultisigChainIds] = useState<number[]>([])
  const isMultisigRow = (chainId: number) => multisigChainIds.includes(Number(chainId))

  const updateStatus = async (
    payoutId: number,
    payout_status: string,
    successMsg = 'Updated successfully!',
    extras?: { account_password?: string; tx?: string; crypto_amount?: string | number }
  ) => {
    try {
      setLoadingId(payoutId)
      const response: any = await axios.put(Http.update_payout_by_id, {
        id: payoutId,
        payout_status,
        ...(extras?.account_password ? { account_password: extras.account_password } : {}),
        ...(extras?.tx ? { tx: extras.tx } : {}),
        ...(extras?.crypto_amount != null ? { crypto_amount: String(extras.crypto_amount) } : {}),
      })
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(successMsg)
        setSnackOpen(true)
        await init(network, storeId, props.status)
        return true
      }

      setSnackSeverity('error')
      setSnackMessage(response.message || 'Update failed!')
      setSnackOpen(true)
      // Verification soft-fail moves the row to In Progress — refresh so it leaves this tab.
      if (String(response.message || '').includes('In Progress')) {
        await init(network, storeId, props.status)
      }
      return false
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
      return false
    } finally {
      setLoadingId(null)
    }
  }

  const onClickSend = (row: RowType) => {
    switch (row.chainId) {
      case CHAINS.BITCOIN:
        window.location.href = `/wallets/bitcoin/send?payoutId=${row.payoutId}`
        return
      case CHAINS.LITECOIN:
        window.location.href = `/wallets/litecoin/send?payoutId=${row.payoutId}`
        return
      case CHAINS.XRP:
        window.location.href = `/wallets/xrp/send?payoutId=${row.payoutId}`
        return
      case CHAINS.BITCOINCASH:
        window.location.href = `/wallets/bitcoincash/send?payoutId=${row.payoutId}`
        return
      case CHAINS.ETHEREUM:
      case CHAINS.BSC:
      case CHAINS.ARBITRUM:
      case CHAINS.ARBITRUMNOVA:
      case CHAINS.AVALANCHE:
      case CHAINS.POLYGON:
      case CHAINS.BASE:
      case CHAINS.OPTIMISM:
        window.location.href = `/wallets/send?chainId=${row.chainId}&payoutId=${row.payoutId}`
        return
      case CHAINS.TRON:
        window.location.href = `/wallets/tron/send?payoutId=${row.payoutId}`
        return
      case CHAINS.SOLANA:
        window.location.href = `/wallets/solana/send?payoutId=${row.payoutId}`
        return
      case CHAINS.TON:
        window.location.href = `/wallets/ton/send?payoutId=${row.payoutId}`
        return
      default:
        setSnackSeverity('error')
        setSnackMessage('Sending payouts is not supported for this chain yet.')
        setSnackOpen(true)
    }
  }

  const onClickProposeMultisig = async (row: RowType) => {
    try {
      setLoadingId(row.payoutId)
      const response: any = await axios.post(Http.propose_multisig_payout, {
        store_id: storeId,
        id: row.id,
        network: network === 'mainnet' ? 1 : 2,
      })
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(
          `Multisig proposal #${response.data?.id} created (${response.data?.proposalStatus}). Sign it in the panel above.`
        )
        setSnackOpen(true)
        props.onMultisigProposed?.()
        await init(network, storeId, props.status)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Could not create multisig proposal')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setLoadingId(null)
    }
  }

  const openMarkPaid = (row: RowType) => {
    setMarkPaidRow(row)
    setMarkPaidTx(String(row.transaction || '').trim())
    setMarkPaidAmount(row.cryptoAmount != null ? String(row.cryptoAmount) : '')
  }

  const submitMarkPaid = async () => {
    if (!markPaidRow) return
    const tx = markPaidTx.trim()
    const amount = markPaidAmount.trim()
    if (!tx) {
      setSnackSeverity('error')
      setSnackMessage('Paste the on-chain transaction hash.')
      setSnackOpen(true)
      return
    }
    if (!amount || !BigIsPositive(amount)) {
      setSnackSeverity('error')
      setSnackMessage('Enter a valid crypto amount.')
      setSnackOpen(true)
      return
    }

    const { promptAccountPassword } = await import('@/utils/wallet-password')
    const accountPassword = await promptAccountPassword(
      'Enter your account password to mark payout as paid'
    )
    if (accountPassword === null) return

    const ok = await updateStatus(markPaidRow.payoutId, PAYOUT_STATUS.Completed, 'Marked as paid', {
      account_password: accountPassword,
      tx,
      crypto_amount: amount,
    })
    if (ok) setMarkPaidRow(null)
  }

  const init = async (
    currentNetwork: string,
    currentStoreId: number,
    status: (typeof PAYOUT_STATUS)[keyof typeof PAYOUT_STATUS]
  ) => {
    try {
      setLoading(true)
      if (!currentStoreId) {
        setRows([])
        return
      }

      const response: any = await axios.get(Http.find_payout, {
        params: {
          store_id: currentStoreId,
          network: currentNetwork === 'mainnet' ? 1 : 2,
          payout_status: status,
        },
      })

      if (response.result) {
        const nextRows: RowType[] = (response.data ?? []).map((item: any, index: number) => ({
          id: item.id ?? index + 1,
          payoutId: item.payoutId,
          chainId: item.chainId,
          network: Number(item.network) || (currentNetwork === 'mainnet' ? 1 : 2),
          address: item.address,
          createdDate: new Date(item.createdAt).toLocaleString(),
          fiatAmount: `${CURRENCY_SYMBOLS[item.currency] ?? ''}${item.amount}`,
          crypto: item.crypto,
          cryptoAmount:
            item.cryptoAmount != null && BigIsPositive(item.cryptoAmount)
              ? String(item.cryptoAmount)
              : null,
          sourceType: item.sourceType,
          externalPaymentId: item.externalPaymentId,
          chainName: FindChainNamesByChains(item.chainId),
          transaction: item.tx || '',
        }))
        setRows(nextRows)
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

  useEffect(() => {
    let cancelled = false
    const loadMode = async () => {
      try {
        const networkId = network === 'mainnet' ? 1 : 2
        const response: any = await axios.get(Http.find_payout_setting, {
          params: {
            store_id: storeId,
            network: networkId,
          },
        })
        if (cancelled || !response.result || !Array.isArray(response.data)) return
        const ids = response.data
          .filter(
            (row: { chainId?: number; network?: number; payoutMode?: string }) =>
              row.payoutMode === 'multisig' &&
              (row.network == null || Number(row.network) === networkId)
          )
          .map((row: { chainId?: number }) => Number(row.chainId))
        setMultisigChainIds(ids)
      } catch {
        if (!cancelled) setMultisigChainIds([])
      }
    }
    if (storeId) void loadMode()
    return () => {
      cancelled = true
    }
  }, [network, storeId])

  const totalPages = Math.ceil(rows.length / PAGE_SIZE)
  const pagedRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const showActions =
    props.status === PAYOUT_STATUS.AwaitingApproval ||
    props.status === PAYOUT_STATUS.AwaitingPayment ||
    props.status === PAYOUT_STATUS.InProgress

  const renderSource = (row: RowType) => {
    const label = tPayoutSourceLabel(t, row.sourceType)
    const isEscrow = ESCROW_SOURCES.has(row.sourceType)
    const orderId = Number(row.externalPaymentId)
    return (
      <div className="space-y-1">
        <Badge
          variant="outline"
          className={`font-normal ${
            isEscrow ? 'border-amber-500/40 text-amber-700 dark:text-amber-400' : ''
          }`}
        >
          {label}
        </Badge>
        {isEscrow && orderId > 0 ? (
          <div>
            <Link
              href={`/payments/invoices/${orderId}`}
              className="text-xs text-primary hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              {t('grid.payoutUi.invoiceLink', { id: orderId })}
            </Link>
          </div>
        ) : orderId > 0 ? (
          <div className="text-xs text-muted-foreground">{t('grid.payoutUi.ref', { id: orderId })}</div>
        ) : null}
      </div>
    )
  }

  const renderActions = (row: RowType) => {
    const busy = loadingId === row.payoutId

    if (props.status === PAYOUT_STATUS.AwaitingApproval) {
      return (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <Button size="sm" className="h-8 gap-1.5" disabled={busy} onClick={() => setPendingApprove(row)}>
            <Check className="h-3.5 w-3.5" />
            {t('grid.payoutUi.approve')}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-8 w-8" disabled={busy}>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setPendingCancel(row)}
              >
                <X className="mr-2 h-3.5 w-3.5" />
                {t('grid.payoutUi.cancelPayout')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )
    }

    if (props.status === PAYOUT_STATUS.AwaitingPayment) {
      const primarySend =
        isMultisigRow(row.chainId) ? (
          <Button
            size="sm"
            className="h-8 gap-1.5"
            disabled={busy}
            onClick={() => void onClickProposeMultisig(row)}
          >
            <Send className="h-3.5 w-3.5" />
            {t('grid.payoutUi.proposeMultisig')}
          </Button>
        ) : (
          <Button size="sm" className="h-8 gap-1.5" disabled={busy} onClick={() => onClickSend(row)}>
            <Send className="h-3.5 w-3.5" />
            {t('grid.payoutUi.send')}
          </Button>
        )

      return (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {primarySend}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-8 w-8" disabled={busy}>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => openMarkPaid(row)}>
                <CircleCheck className="mr-2 h-3.5 w-3.5" />
                {t('grid.payoutUi.markPaidWithTx')}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setPendingReject(row)}>
                <Ban className="mr-2 h-3.5 w-3.5" />
                {t('grid.payoutUi.returnForApproval')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setPendingCancel(row)}
              >
                <X className="mr-2 h-3.5 w-3.5" />
                {t('grid.payoutUi.cancelPayout')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )
    }

    if (props.status === PAYOUT_STATUS.InProgress) {
      return (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <Button size="sm" className="h-8 gap-1.5" disabled={busy} onClick={() => openMarkPaid(row)}>
            <CircleCheck className="h-3.5 w-3.5" />
            {t('grid.payoutUi.confirmPaid')}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-8 w-8" disabled={busy}>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {!isMultisigRow(row.chainId) ? (
                <DropdownMenuItem onClick={() => onClickSend(row)}>
                  <Send className="mr-2 h-3.5 w-3.5" />
                  {t('grid.payoutUi.openSendAgain')}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setPendingCancel(row)}
              >
                <X className="mr-2 h-3.5 w-3.5" />
                {t('grid.payoutUi.cancelPayout')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )
    }

    return null
  }

  if (loading && rows.length === 0) {
    return <LoadingBlock label={t('grid.loading.payouts')} />
  }

  return (
    <div className={loading ? 'w-full space-y-4 opacity-60 pointer-events-none' : 'w-full space-y-4'}>
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('grid.amount')}</TableHead>
              <TableHead>{t('grid.chain')}</TableHead>
              <TableHead>{t('grid.destination')}</TableHead>
              <TableHead>{t('grid.source')}</TableHead>
              <TableHead>{t('grid.transactionLabel')}</TableHead>
              <TableHead>{t('grid.created')}</TableHead>
              {showActions ? <TableHead className="text-right">{t('grid.actions')}</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedRows.length > 0 ? (
              pagedRows.map((row) => {
                const txUrl =
                  row.transaction &&
                  GetBlockchainTxUrlByChainIds(row.network === 1, row.chainId as CHAINS, row.transaction)
                return (
                  <TableRow key={row.payoutId}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <div
                          className="font-mono text-sm font-medium tabular-nums"
                          title={
                            row.cryptoAmount != null
                              ? `${row.cryptoAmount} ${row.crypto}`
                              : undefined
                          }
                        >
                          {row.cryptoAmount != null ? (
                            <>
                              {row.cryptoAmount} {row.crypto}
                            </>
                          ) : (
                            <span className="text-muted-foreground">— {row.crypto}</span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          <SensitiveValue kind="amount" value={row.fiatAmount} />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{row.chainName}</TableCell>
                    <TableCell className="font-mono text-xs max-w-[180px]">
                      <SensitiveValue kind="address" value={row.address} visibleChars={10} />
                    </TableCell>
                    <TableCell>{renderSource(row)}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {row.transaction ? (
                        <div className="flex items-center gap-1">
                          {txUrl ? (
                            <Link
                              href={txUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-primary hover:underline"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {OmitMiddleString(row.transaction, 8)}
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </Link>
                          ) : (
                            <SensitiveValue kind="text" value={row.transaction} visibleChars={10} />
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                      {row.createdDate}
                    </TableCell>
                    {showActions ? (
                      <TableCell className="text-right">{renderActions(row)}</TableCell>
                    ) : null}
                  </TableRow>
                )
              })
            ) : (
              <TableRow>
                <TableCell
                  colSpan={showActions ? 7 : 6}
                  className="h-24 text-center text-muted-foreground"
                >
                  {t('grid.empty.payouts')}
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
        open={pendingCancel !== null}
        onOpenChange={(open) => {
          if (!open && loadingId === null) setPendingCancel(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('grid.payoutUi.cancelTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('grid.payoutUi.cancelDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loadingId !== null}>{t('grid.payoutUi.keepPayout')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={loadingId !== null}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault()
                if (pendingCancel) {
                  updateStatus(pendingCancel.payoutId, PAYOUT_STATUS.Cancelled, 'Payout cancelled').finally(
                    () => setPendingCancel(null)
                  )
                }
              }}
            >
              {loadingId !== null ? t('grid.payoutUi.cancelling') : t('grid.payoutUi.cancelPayout')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={pendingApprove !== null}
        onOpenChange={(open) => {
          if (!open && loadingId === null) setPendingApprove(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('grid.payoutUi.approveTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('grid.payoutUi.approveDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loadingId !== null}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={loadingId !== null}
              onClick={(e) => {
                e.preventDefault()
                if (pendingApprove) {
                  updateStatus(
                    pendingApprove.payoutId,
                    PAYOUT_STATUS.AwaitingPayment,
                    'Payout approved'
                  ).finally(() => setPendingApprove(null))
                }
              }}
            >
              {loadingId !== null ? t('grid.payoutUi.approving') : t('grid.payoutUi.approve')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={pendingReject !== null}
        onOpenChange={(open) => {
          if (!open && loadingId === null) setPendingReject(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Return payout for approval?</AlertDialogTitle>
            <AlertDialogDescription>
              Sends the payout back to Awaiting Approval. No on-chain payment will be made.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loadingId !== null}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={loadingId !== null}
              onClick={(e) => {
                e.preventDefault()
                if (pendingReject) {
                  updateStatus(
                    pendingReject.payoutId,
                    PAYOUT_STATUS.AwaitingApproval,
                    'Returned for approval'
                  ).finally(() => setPendingReject(null))
                }
              }}
            >
              {loadingId !== null ? 'Updating...' : 'Return for approval'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={markPaidRow !== null}
        onOpenChange={(open) => {
          if (!open && loadingId === null) setMarkPaidRow(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {props.status === PAYOUT_STATUS.InProgress ? 'Confirm paid' : 'Mark paid with tx hash'}
            </DialogTitle>
            <DialogDescription>
              We verify destination, asset, and amount on-chain before completing. If the tx is not
              confirmed yet, the payout stays In Progress so you can retry.
            </DialogDescription>
          </DialogHeader>
          {markPaidRow ? (
            <div className="space-y-4 py-1">
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
                <div className="font-medium">
                  {markPaidAmount || markPaidRow.cryptoAmount || '—'} {markPaidRow.crypto}
                </div>
                <div className="mt-1 font-mono text-xs text-muted-foreground break-all">
                  → {markPaidRow.address}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="mark-paid-tx">Transaction hash</Label>
                <Input
                  id="mark-paid-tx"
                  value={markPaidTx}
                  onChange={(e) => setMarkPaidTx(e.target.value)}
                  placeholder="Paste tx hash"
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="mark-paid-amount">Crypto amount</Label>
                <Input
                  id="mark-paid-amount"
                  value={markPaidAmount}
                  onChange={(e) => setMarkPaidAmount(e.target.value)}
                  placeholder={`${markPaidRow.crypto} amount`}
                  className="font-mono text-xs"
                />
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={loadingId !== null}
              onClick={() => setMarkPaidRow(null)}
            >
              Cancel
            </Button>
            <Button disabled={loadingId !== null} onClick={() => void submitMarkPaid()}>
              {loadingId !== null ? 'Verifying…' : 'Confirm paid'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
