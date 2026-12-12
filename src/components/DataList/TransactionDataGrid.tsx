import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Inbox,
  List,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { CHAINNAMES, CHAINS } from '@/packages/constants/blockchain'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { FormatCryptoDisplay } from '@/utils/number'
import { cn } from '@/lib/utils'
import {
  FindChainNamesByChains,
  GetBlockchainAddressUrlByChainIds,
  GetBlockchainTxUrlByChainIds,
} from '@/utils/web3'
import { useShallow } from 'zustand/react/shallow'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { SensitiveValue } from '@/components/Common/SensitiveValue'
import { useHideSensitiveInfo } from '@/hooks/useHideSensitiveInfo'
import { gridPageOf } from '@/utils/payments-i18n'

interface RowType {
  id: number
  chainId: number
  chainName: CHAINNAMES
  hash: string
  address: string
  fromAddress: string
  toAddress: string
  token: string
  transactionType: string
  amount: number
  blockTimestamp: string
}

interface GridType {
  source: 'dashboard' | 'none'
  chain?: CHAINS
  storeId?: number
  network: string
  address?: string
  /** When false, empty state explains that block scanning / monitoring is off. */
  monitoringEnabled?: boolean
  /** Hide the nested card title when the parent page already has a PageHeader. */
  hideChrome?: boolean
}

function normalizeDirection(type?: string): 'received' | 'send' | 'other' {
  const t = (type || '').toLowerCase()
  if (t.includes('receiv') || t === 'in') return 'received'
  if (t.includes('send') || t === 'out') return 'send'
  return 'other'
}

export default function TransactionDataGrid(props: GridType) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<RowType[]>([])
  const [page, setPage] = useState(1)
  const [pageSize] = useState(10)
  const [rowCount, setRowCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [selectedValue, setSelectedValue] = useState<RowType>()
  const [loading, setLoading] = useState(false)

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

  const { amount, text } = useHideSensitiveInfo()

  const onClickRow = (row: RowType) => {
    setSelectedValue(row)
    setOpen(true)
  }

  const init = async (
    pageNum: number,
    size: number,
    chain: number,
    storeIdValue: number,
    networkValue: string,
    address?: string
  ) => {
    try {
      // Address is optional: empty → all store wallet addresses.
      if (!storeIdValue || !networkValue) {
        return
      }

      setLoading(true)
      const addressParam = String(address || '').trim()
      const response: any = await axios.get(Http.find_transaction, {
        params: {
          ...(Number.isFinite(chain) && chain > 0 ? { chain_id: chain } : {}),
          store_id: storeIdValue,
          network: networkValue === 'mainnet' ? 1 : 2,
          ...(addressParam ? { address: addressParam } : {}),
          page: pageNum,
          page_size: size,
        },
      })

      if (response.result) {
        const list = response.data?.transactions ?? []
        if (list.length > 0) {
          const rt: RowType[] = list.map((item: any, index: number) => {
            const chainId = item.chainId ?? item.chain_id
            const blockTimestamp = item.blockTimestamp ?? item.block_timestamp
            return {
              id: index + 1,
              chainId,
              chainName: FindChainNamesByChains(chainId),
              hash: item.hash,
              address: item.address,
              fromAddress: item.fromAddress ?? item.from_address,
              toAddress: item.toAddress ?? item.to_address,
              token: item.token,
              transactionType: item.transactType ?? item.transact_type,
              amount: item.amount,
              blockTimestamp: (() => {
                const ts = Number(blockTimestamp)
                if (!Number.isFinite(ts) || ts <= 0) return '—'
                const ms = ts < 1e12 ? ts * 1000 : ts
                return new Date(ms).toLocaleString()
              })(),
            }
          })
          setRows(rt)
          setPage(Number(response.data.page) || pageNum)
          setRowCount(Number(response.data.total) || list.length)
        } else {
          setRows([])
          setRowCount(0)
        }
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Could not load data.')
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

  const resolvedStoreId = Number(props.storeId ?? storeId)
  const addressFilter = String(props.address || '').trim()

  const fetchPage = async (newPage: number) => {
    setPage(newPage)
    await init(
      newPage,
      pageSize,
      Number(props.chain),
      resolvedStoreId,
      props.network,
      addressFilter
    )
  }

  useEffect(() => {
    const timer = setInterval(() => {
      init(page, pageSize, Number(props.chain), resolvedStoreId, props.network, addressFilter)
    }, 10 * 1000)

    return () => clearInterval(timer)
  }, [props.chain, resolvedStoreId, props.network, addressFilter, page])

  useEffect(() => {
    setPage(1)
    init(1, pageSize, Number(props.chain), resolvedStoreId, props.network, addressFilter)
  }, [props.chain, resolvedStoreId, props.network, addressFilter])

  const totalPages = Math.max(1, Math.ceil(rowCount / pageSize))
  const canFetch = Boolean(resolvedStoreId && props.network)
  const monitoringOff = props.monitoringEnabled === false

  const summaryText = !canFetch
    ? t('grid.transactionUi.selectStore')
    : monitoringOff
      ? t('grid.transactionUi.monitoringDisabled')
      : loading && rows.length === 0
        ? t('common.loading')
        : rowCount > 0
          ? t('grid.transactionUi.monitoredRecords', { count: rowCount })
          : addressFilter
            ? t('grid.transactionUi.noRecordsFilter')
            : t('grid.transactionUi.noTransactionsYet')

  return (
    <div className="w-full space-y-4">
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        {!props.hideChrome ? (
          <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-3">
            <div>
              <p className="text-sm font-semibold">{t('grid.transactionUi.title')}</p>
              <p className="text-xs text-muted-foreground">{summaryText}</p>
            </div>
          </div>
        ) : rowCount > 0 || loading ? (
          <div className="border-b px-4 py-2.5 text-xs text-muted-foreground">{summaryText}</div>
        ) : null}

        {loading && rows.length === 0 && canFetch && !monitoringOff ? (
          <LoadingBlock label={t('grid.loading.transactions')} compact />
        ) : !canFetch || rows.length === 0 || monitoringOff ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <Inbox className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium">
              {!canFetch
                ? t('grid.transactionUi.waitingForStore')
                : monitoringOff
                  ? t('grid.transactionUi.monitoringOff')
                  : t('grid.transactionUi.noTransactionsFound')}
            </p>
            <p className="max-w-sm text-xs text-muted-foreground">
              {!canFetch
                ? t('grid.transactionUi.waitingForStoreHint')
                : monitoringOff
                  ? t('grid.transactionUi.monitoringOffHint')
                  : addressFilter
                    ? t('grid.transactionUi.filterHint')
                    : t('grid.transactionUi.defaultHint')}
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {rows.map((row) => {
              const direction = normalizeDirection(row.transactionType)
              const explorerUrl = GetBlockchainTxUrlByChainIds(
                // Prefer the grid's own network prop; do not let global mainnet override a testnet grid.
                (props.network || network) === 'mainnet',
                row.chainId,
                row.hash
              )
              const counterparty =
                direction === 'received'
                  ? row.fromAddress
                  : direction === 'send'
                    ? row.toAddress
                    : row.toAddress || row.fromAddress

              return (
                <li key={`${row.hash}-${row.id}`}>
                  <button
                    type="button"
                    className="flex w-full flex-col gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between"
                    onClick={() => onClickRow(row)}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div
                        className={cn(
                          'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                          direction === 'received' && 'bg-emerald-500/10 text-emerald-600',
                          direction === 'send' && 'bg-orange-500/10 text-orange-600',
                          direction === 'other' && 'bg-muted text-muted-foreground'
                        )}
                      >
                        {direction === 'received' ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : direction === 'send' ? (
                          <ArrowUpRight className="h-4 w-4" />
                        ) : (
                          <List className="h-4 w-4" />
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold" title={`${row.amount} ${row.token}`}>
                            {amount(FormatCryptoDisplay(row.amount, { coin: row.token }))}{' '}
                            {row.token}
                          </p>
                          {row.transactionType && (
                            <Badge variant="outline" className="font-normal capitalize">
                              {row.transactionType}
                            </Badge>
                          )}
                          <Badge variant="secondary" className="font-normal">
                            {row.chainName}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          {explorerUrl ? (
                            <Link
                              href={explorerUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-primary underline-offset-4 hover:underline"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {text(row.hash, 10)}
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </Link>
                          ) : (
                            <span className="font-mono">{text(row.hash, 10)}</span>
                          )}
                          {counterparty ? (
                            <span className="font-mono">
                              {direction === 'received'
                                ? t('grid.transactionUi.from')
                                : direction === 'send'
                                  ? t('grid.transactionUi.to')
                                  : ''}
                              {text(counterparty, 8)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <p className="shrink-0 text-xs text-muted-foreground sm:text-right">
                      {row.blockTimestamp}
                    </p>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {canFetch && rowCount > 0 && (
        <div className="flex items-center justify-end gap-2">
          <span className="text-sm text-muted-foreground">
            {gridPageOf(t, page, totalPages)}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={page <= 1}
            onClick={() => fetchPage(page - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
            {t('grid.pagination.previous')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={page >= totalPages}
            onClick={() => fetchPage(page + 1)}
          >
            {t('grid.pagination.next')}
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      <TxDialog
        row={selectedValue as RowType}
        open={open}
        onClose={() => setOpen(false)}
        network={props.network}
      />
    </div>
  )
}

export type TxDialogProps = {
  open: boolean
  row: RowType
  onClose: () => void
  network: string
}

function DetailRow({
  label,
  children,
  bold,
}: {
  label: string
  children: React.ReactNode
  bold?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className="text-sm text-muted-foreground shrink-0">{label}</span>
      <span className={`text-sm text-right break-all ${bold ? 'font-semibold' : ''}`}>
        {children}
      </span>
    </div>
  )
}

function ExplorerLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline font-mono text-xs"
      onClick={(e) => e.stopPropagation()}
    >
      {children}
      <ExternalLink className="h-3 w-3 shrink-0" />
    </Link>
  )
}

function TxDialog(props: TxDialogProps) {
  const { t } = useTranslation()
  const { onClose, row, open, network } = props
  const { amount, address, text } = useHideSensitiveInfo()

  if (!row) return null

  const isMainnet = network === 'mainnet'

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('grid.transactionUi.detailTitle')}</DialogTitle>
        </DialogHeader>

        <div className="space-y-0.5 pt-2">
          <DetailRow label={t('grid.chain')}>{row.chainName}</DetailRow>
          <DetailRow label={t('grid.transactionUi.hash')}>
            <ExplorerLink href={GetBlockchainTxUrlByChainIds(isMainnet, row.chainId, row.hash)}>
              {text(row.hash, 10)}
            </ExplorerLink>
          </DetailRow>
          <DetailRow label={t('grid.transactionUi.address')}>
            <ExplorerLink
              href={GetBlockchainAddressUrlByChainIds(isMainnet, row.chainId, row.address)}
            >
              {address(row.address, 10)}
            </ExplorerLink>
          </DetailRow>
          <DetailRow label={t('grid.transactionUi.fromAddress')}>
            <ExplorerLink
              href={GetBlockchainAddressUrlByChainIds(isMainnet, row.chainId, row.fromAddress)}
            >
              {address(row.fromAddress, 10)}
            </ExplorerLink>
          </DetailRow>
          <DetailRow label={t('grid.transactionUi.toAddress')}>
            <ExplorerLink
              href={GetBlockchainAddressUrlByChainIds(isMainnet, row.chainId, row.toAddress)}
            >
              {address(row.toAddress, 10)}
            </ExplorerLink>
          </DetailRow>
          <Separator className="my-2" />
          <DetailRow label={t('grid.transactionUi.token')} bold>
            {row.token}
          </DetailRow>
          <DetailRow label={t('grid.transactionUi.transactionType')}>{row.transactionType}</DetailRow>
          <DetailRow label={t('grid.amount')} bold>
            <span title={`${row.amount} ${row.token}`}>
              {amount(FormatCryptoDisplay(row.amount, { coin: row.token }))} {row.token}
            </span>
          </DetailRow>
          <Separator className="my-2" />
          <DetailRow label={t('grid.transactionUi.blockTimestamp')}>{row.blockTimestamp}</DetailRow>
        </div>
      </DialogContent>
    </Dialog>
  )
}
