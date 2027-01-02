import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouter } from 'next/router'
import Link from 'next/link'
import Image from 'next/image'
import { Copy, ExternalLink, Archive, CreditCard, Share2 } from 'lucide-react'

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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

import { useSnackPresistStore, useStorePresistStore } from '@/lib/store'
import { CURRENCY_SYMBOLS, ORDER_STATUS } from '@/packages/constants'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { InvoiceEventDataTab } from '../../DataList/InvoiceEventDataTab'
import InvoiceEscrowPanel from './InvoiceEscrowPanel'
import AssistantPanel from '@/components/Ai/AssistantPanel'
import {
  FindChainNamesByChains,
  GetBlockchainAddressUrlByChainIds,
  GetBlockchainTxUrlByChainIds,
} from '@/utils/web3'
import { CHAINS } from '@/packages/constants/blockchain'
import { FormatCryptoAmount } from '@/utils/number'
import { formatBlockchainTime } from '@/utils/invoice-format'
import { OmitMiddleString } from '@/utils/strings'
import { GetImgSrcByChain } from '@/utils/qrcode'
import { useShallow } from 'zustand/react/shallow'
import { OrderType } from '@/utils/types'

const PaymentInvoiceDetails = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const { id } = router.query
  const [order, setOrder] = useState<OrderType>()
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [eventsVersion, setEventsVersion] = useState(0)
  const [archiving, setArchiving] = useState(false)

  const { storeName } = useStorePresistStore(
    useShallow((state) => ({
      storeName: state.storeName,
    }))
  )

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const init = async (id: any) => {
    try {
      const response: any = await axios.get(Http.find_invoice_by_id, {
        params: { id },
      })

      if (response.result) {
        setOrder(response.data)
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('payments.invoices.snack.notFound'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  useEffect(() => {
    id && init(id)
  }, [id])

  if (!order) {
    return <div className="py-20 text-center">{t('payments.invoices.detail.loading')}</div>
  }

  const onClickArchive = async () => {
    try {
      setArchiving(true)
      const response: any = await axios.put(Http.update_invoice_order_status_by_order_id, {
        order_id: order.orderId,
        order_status: ORDER_STATUS.Invalid,
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('common.updatedSuccessfully'))
        setSnackOpen(true)
        setConfirmArchive(false)

        window.location.reload()
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('payments.invoices.snack.tryAgain'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setArchiving(false)
    }
  }

  const copyToClipboard = async (text: string, successMessage?: string) => {
    const copiedMsg = successMessage ?? t('common.copySuccess')
    if (!text) return
    await navigator.clipboard.writeText(text)
    setSnackMessage(copiedMsg)
    setSnackSeverity('success')
    setSnackOpen(true)
  }

  const buildCheckoutShareUrl = () => {
    if (!order?.orderId) return ''
    const token = String(order.accessToken || '').trim()
    const path = token
      ? `/invoices/${order.orderId}?t=${encodeURIComponent(token)}`
      : `/invoices/${order.orderId}`
    if (typeof window === 'undefined') return path
    return `${window.location.origin}${path}`
  }

  const onCopyPaymentLink = async () => {
    const url = buildCheckoutShareUrl()
    if (!url || !order?.accessToken) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.snack.paymentLinkUnavailable'))
      setSnackOpen(true)
      return
    }
    await copyToClipboard(url, t('payments.invoices.snack.paymentLinkCopied'))
  }

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case ORDER_STATUS.Settled:
        return (
          <Badge className="bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 border-emerald-200">
            {t('payments.invoices.detail.settled')}
          </Badge>
        )
      case ORDER_STATUS.Processing:
        return (
          <Badge className="bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 border-blue-200">
            {t('payments.invoices.detail.processing')}
          </Badge>
        )
      case ORDER_STATUS.Expired:
      case ORDER_STATUS.Invalid:
        return <Badge variant="destructive">{status}</Badge>
      default:
        return <Badge variant="outline">{status || t('payments.invoices.detail.unknown')}</Badge>
    }
  }

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {t('payments.invoices.detail.title')}
            </h1>
            <span className="text-2xl font-semibold text-muted-foreground">#{order.orderId}</span>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {t('payments.invoices.detail.storeLabel')}:{' '}
            <span className="font-medium text-foreground">{storeName}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            className="gap-1.5"
            onClick={onCopyPaymentLink}
            disabled={!order.accessToken}
            title={t('payments.invoices.detail.copyPaymentLinkTitle')}
          >
            <Share2 className="h-4 w-4" />
            {t('payments.invoices.detail.copyPaymentLink')}
          </Button>

          <Button
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-sm"
            onClick={() => {
              // Open buyer checkout with share token so private windows work too.
              window.location.href = buildCheckoutShareUrl() || `/invoices/${order.orderId}`
            }}
          >
            <CreditCard className="w-4 h-4 mr-2" />
            {t('payments.invoices.detail.checkout')}
          </Button>

          {order.orderStatus !== ORDER_STATUS.Invalid && (
            <Button
              variant="outline"
              className="text-destructive border-destructive/30 hover:bg-destructive/10"
              onClick={() => setConfirmArchive(true)}
            >
              <Archive className="w-4 h-4 mr-2" />
              {t('payments.invoices.detail.archive')}
            </Button>
          )}
        </div>
      </div>

      <AlertDialog
        open={confirmArchive}
        onOpenChange={(open) => {
          if (!archiving) setConfirmArchive(open)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('payments.invoices.detail.archiveConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('payments.invoices.detail.archiveConfirmDesc')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archiving}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={archiving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault()
                onClickArchive()
              }}
            >
              {archiving
                ? t('payments.invoices.detail.archiving')
                : t('payments.invoices.detail.archiveInvoice')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-semibold">
                {t('payments.invoices.detail.generalInfo')}
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border/60 text-sm">
              <DetailRow label={t('payments.invoices.detail.storeLabel')} value={storeName} />
              <DetailRow
                label={t('payments.invoices.detail.orderId')}
                value={<span className="font-mono font-medium">{order.orderId}</span>}
              />
              <DetailRow label={t('payments.invoices.detail.sourceType')} value={order.sourceType} />
              <DetailRow
                label={t('payments.invoices.detail.state')}
                value={
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {renderStatusBadge(order.orderStatus)}
                    {order.amlStatus &&
                    !['none', 'clear'].includes(String(order.amlStatus)) ? (
                      <Badge
                        variant="outline"
                        className="font-normal border-red-500/40 text-red-700 dark:text-red-400"
                      >
                        AML {order.amlStatus}
                      </Badge>
                    ) : null}
                    {order.escrowStatus &&
                    String(order.escrowStatus).toLowerCase() !== 'none' ? (
                      <Badge
                        variant="outline"
                        className="font-normal capitalize border-amber-500/40 text-amber-700 dark:text-amber-400"
                      >
                        {t('payments.invoices.detail.escrowBadge', {
                          status: order.escrowStatus,
                        })}
                      </Badge>
                    ) : null}
                  </div>
                }
              />
              <DetailRow
                label={t('payments.invoices.detail.createdDate')}
                value={order.createdAt ? new Date(order.createdAt).toLocaleString() : '-'}
              />
              <DetailRow
                label={t('payments.invoices.detail.expirationDate')}
                value={order.expirationAt ? new Date(order.expirationAt).toLocaleString() : '-'}
              />
              <DetailRow
                label={t('payments.invoices.detail.totalAmountDue')}
                value={
                  <span className="font-semibold text-base">
                    {CURRENCY_SYMBOLS[order.currency]}
                    {order.amount}
                  </span>
                }
              />
              <DetailRow
                label={t('payments.invoices.detail.refundEmail')}
                value={order.buyerEmail || '-'}
              />
              {order.accessToken ? (
                <DetailRow
                  label={t('payments.invoices.detail.paymentLink')}
                  value={
                    <div className="flex items-center gap-1.5 max-w-full">
                      <span
                        className="font-mono text-xs break-all text-left"
                        title={buildCheckoutShareUrl()}
                      >
                        {OmitMiddleString(buildCheckoutShareUrl(), 18)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 shrink-0"
                        onClick={onCopyPaymentLink}
                        title={t('payments.invoices.detail.copyLinkTitle')}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  }
                />
              ) : null}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">
                  {t('payments.invoices.detail.productInfo')}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                <DetailRow
                  label={t('payments.invoices.form.itemDescription')}
                  value={order.description || t('payments.invoices.detail.noDescription')}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">
                  {t('payments.invoices.detail.buyerInfo')}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                <DetailRow label={t('payments.invoices.detail.email')} value={order.buyerEmail || '-'} />
              </CardContent>
            </Card>
          </div>

          <InvoiceEscrowPanel
            order={order}
            onUpdated={async () => {
              await init(id)
              setEventsVersion((v) => v + 1)
            }}
          />

          <AssistantPanel orderId={String(order.orderId)} compact />
        </div>

        <div className="lg:col-span-1 space-y-6">
          <Card className="border-primary/20 shadow-sm">
            <CardHeader className="pb-3 bg-muted/20">
              <CardTitle className="text-lg font-semibold flex items-center justify-between">
                {t('payments.invoices.detail.summary')}
                {order.chainId && (
                  <div className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground bg-background px-2 py-1 rounded-md border">
                    <Image
                      alt="chain icon"
                      width={18}
                      height={18}
                      src={GetImgSrcByChain(order.chainId)}
                      className="rounded-full h-4 w-4"
                    />
                    <span>{FindChainNamesByChains(order.chainId)?.toUpperCase()}</span>
                  </div>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border/60 text-sm pt-2">
              <DetailRow
                label={t('payments.invoices.detail.destination')}
                value={
                  order.destinationAddress ? (
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs break-all">
                        {OmitMiddleString(order.destinationAddress)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 shrink-0"
                        onClick={() => copyToClipboard(order.destinationAddress)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    '-'
                  )
                }
              />

              {order.chainId === CHAINS.BITCOIN && (
                <>
                  {order.lightningInvoice && (
                    <DetailRow
                      label={t('payments.invoices.detail.lightningInvoice')}
                      value={
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs">
                            {OmitMiddleString(order.lightningInvoice)}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 shrink-0"
                            onClick={() => copyToClipboard(order.lightningInvoice)}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      }
                    />
                  )}
                  {order.lightningUrl && (
                    <DetailRow
                      label={t('payments.invoices.detail.lightningUrl')}
                      value={
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs">
                            {OmitMiddleString(order.lightningUrl)}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 shrink-0"
                            onClick={() => copyToClipboard(order.lightningUrl)}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      }
                    />
                  )}
                </>
              )}

              {order.paymentMethod && (
                <DetailRow
                  label={t('payments.invoices.detail.paymentMethod')}
                  value={order.paymentMethod}
                />
              )}

              <DetailRow
                label={t('payments.invoices.form.rate')}
                value={`${CURRENCY_SYMBOLS[order.currency] || ''}${FormatCryptoAmount(order.rate, 8)}`}
              />

              <DetailRow
                label={t('payments.invoices.detail.totalDue')}
                value={
                  <span
                    className="font-bold text-foreground font-mono"
                    title={`${order.cryptoAmount} ${order.crypto}`}
                  >
                    {/* API already rounds to token decimals — do not re-truncate USDT to 2dp */}
                    {order.cryptoAmount} {order.crypto}
                  </span>
                }
              />

              <DetailRow
                label={t('payments.invoices.detail.paid')}
                value={
                  order.paid === 1 ? (
                    <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-200">
                      {t('payments.invoices.detail.true')}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="text-muted-foreground">
                      {t('payments.invoices.detail.false')}
                    </Badge>
                  )
                }
              />

              {order.orderStatus === ORDER_STATUS.Settled && (
                <>
                  {order.hash && (
                    <DetailRow
                      label={t('payments.invoices.detail.hash')}
                      value={
                        <Link
                          target="_blank"
                          rel="noreferrer"
                          href={GetBlockchainTxUrlByChainIds(
                            order.network === 1,
                            order.chainId,
                            order.hash
                          )}
                          className="text-xs font-mono text-primary hover:underline inline-flex items-center gap-1 break-all"
                        >
                          {OmitMiddleString(order.hash)}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </Link>
                      }
                    />
                  )}
                  {order.fromAddress && (
                    <DetailRow
                      label={t('payments.invoices.detail.fromAddress')}
                      value={
                        <Link
                          target="_blank"
                          rel="noreferrer"
                          href={GetBlockchainAddressUrlByChainIds(
                            order.network === 1,
                            order.chainId,
                            order.fromAddress
                          )}
                          className="text-xs font-mono text-primary hover:underline inline-flex items-center gap-1 break-all"
                        >
                          {OmitMiddleString(order.fromAddress)}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </Link>
                      }
                    />
                  )}
                  {order.toAddress && (
                    <DetailRow
                      label={t('payments.invoices.detail.toAddress')}
                      value={
                        <Link
                          target="_blank"
                          rel="noreferrer"
                          href={GetBlockchainAddressUrlByChainIds(
                            order.network === 1,
                            order.chainId,
                            order.toAddress
                          )}
                          className="text-xs font-mono text-primary hover:underline inline-flex items-center gap-1 break-all"
                        >
                          {OmitMiddleString(order.toAddress)}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </Link>
                      }
                    />
                  )}
                  {order.blockTimestamp ? (
                    <DetailRow
                      label={t('payments.invoices.detail.blockTimestamp')}
                      value={formatBlockchainTime(order.blockTimestamp)}
                    />
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold">{t('payments.invoices.detail.events')}</CardTitle>
        </CardHeader>
        <CardContent>
          <InvoiceEventDataTab orderId={order.orderId} refreshKey={eventsVersion} />
        </CardContent>
      </Card>
    </div>
  )
}

const DetailRow = ({ label, value }: { label: React.ReactNode; value: React.ReactNode }) => {
  return (
    <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
      <span className="text-muted-foreground text-xs sm:text-sm font-medium shrink-0">{label}</span>
      <div className="text-foreground text-sm text-left sm:text-right font-normal">
        {value || '-'}
      </div>
    </div>
  )
}

export default PaymentInvoiceDetails
