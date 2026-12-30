import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import Head from 'next/head'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { QRCodeSVG } from 'qrcode.react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  ExternalLink,
  HelpCircle,
  Loader2,
  Lock,
  Store as StoreIcon,
  XCircle,
} from 'lucide-react'

import { useSnackPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { FormatCryptoAmount } from '@/utils/number'
import { OmitMiddleString } from '@/utils/strings'
import { CURRENCY_SYMBOLS, ORDER_STATUS } from '@/packages/constants'
import { GetImgSrcByChain, GetImgSrcByCrypto } from '@/utils/qrcode'
import {
  FindChainNamesByChains,
  FindTokenByChainIdsAndSymbol,
  GetBlockchainAddressUrlByChainIds,
  GetBlockchainTxUrlByChainIds,
  GetChainIds,
  IsEvmWalletConnectChain,
} from '@/utils/web3'
import { CHAINS, COINS } from '@/packages/constants/blockchain'
import WalletConnectButton from '@/components/Button/WalletConnectButton'
import HelpDrawer from '@/components/Drawer/HelpDrawer'
import ReportPaymentDialog from '@/components/Dialog/ReportPaymentDialog'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'
import { OrderType } from '@/utils/types'
import { tPaymentLabel } from '@/utils/payments-i18n'
import { UsdcFundingHelp } from './UsdcFundingHelp'
import { escrowReceiptPath } from '@/utils/escrow-receipt'
import { decisionTypeLabel, formatReceiptTime } from '@/components/Receipts/shared'

const DetailRow = ({
  label,
  value,
  bold = false,
}: {
  label: string
  value: React.ReactNode
  bold?: boolean
}) => (
  <div className="flex items-start justify-between gap-4 py-2">
    <span className="shrink-0 text-sm text-muted-foreground">{label}</span>
    <span className={cn('text-right text-sm break-all', bold && 'font-semibold')}>{value}</span>
  </div>
)

function statusTone(status?: string) {
  switch (status) {
    case ORDER_STATUS.Settled:
      return 'bg-emerald-500/10 text-emerald-700 border-emerald-200'
    case ORDER_STATUS.Expired:
      return 'bg-amber-500/10 text-amber-800 border-amber-200'
    case ORDER_STATUS.Invalid:
      return 'bg-destructive/10 text-destructive border-destructive/20'
    case ORDER_STATUS.Processing:
      return 'bg-sky-500/10 text-sky-800 border-sky-200'
    default:
      return 'bg-muted text-foreground border-border'
  }
}

const InvoiceDetails = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const { id, t: accessTokenQuery } = router.query
  const accessToken = String(accessTokenQuery || '')

  const [countdownVal, setCountdownVal] = useState<string>('')
  const [countdownUrgent, setCountdownUrgent] = useState(false)
  const [openDrawer, setOpenDrawer] = useState(false)
  const [openDialog, setOpenDialog] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>('')
  const [copiedKey, setCopiedKey] = useState<string>('')

  const [order, setOrder] = useState<OrderType>()
  const [crypto, setCrypto] = useState<COINS>()
  const [qrCode, setQrCode] = useState<string>('')
  const [destinationAddress, setDestinationAddress] = useState<string>('')
  const orderRef = useRef<OrderType | undefined>(undefined)

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const showSnack = (severity: 'success' | 'error', message: string) => {
    setSnackSeverity(severity)
    setSnackMessage(message)
    setSnackOpen(true)
  }

  const applyPaymentMethod = useCallback((data: OrderType, preferLn = false) => {
    if (preferLn && data.lightningInvoice) {
      setCrypto(COINS.BTC_LN)
      setQrCode(String(data.qrLightningCodeText || `lightning:${data.lightningInvoice}`))
      setDestinationAddress(String(data.lightningInvoice))
      return
    }
    setCrypto(data.crypto as COINS)
    setQrCode(String(data.qrCodeText || ''))
    setDestinationAddress(String(data.destinationAddress || ''))
  }, [])

  const init = useCallback(
    async (invoiceId: string | number, opts?: { silent?: boolean; preferLn?: boolean }) => {
      try {
        if (!opts?.silent) {
          setLoading(true)
          setError('')
        }

        const response: any = await axios.get(Http.find_invoice_by_id, {
          params: {
            id: invoiceId,
            t: accessToken,
          },
        })

        if (response.result && response.data) {
          const data = response.data as OrderType
          const firstLoad = !orderRef.current
          setOrder(data)
          orderRef.current = data
          if (firstLoad) {
            applyPaymentMethod(data, Boolean(opts?.preferLn))
          }
          setError('')
        } else if (!opts?.silent) {
          setError(response.message || t('public.invoice.notFound'))
          showSnack('error', response.message || t('public.invoice.notFound'))
        }
      } catch (e) {
        const message = getApiErrorMessage(e)
        const status = Number((e as any)?.response?.status || 0)
        // Silent status polls must not wipe a working checkout on transient 429s
        if (opts?.silent) {
          if (status !== 429) console.warn('Invoice poll failed', message)
          return
        }
        setError(message)
        showSnack('error', message)
        console.error(e)
      } finally {
        if (!opts?.silent) setLoading(false)
      }
    },
    [accessToken, applyPaymentMethod]
  )

  useEffect(() => {
    if (!id) return
    init(String(id))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when invoice/token changes
  }, [id, accessToken])

  useEffect(() => {
    if (!id || !order) return
    if (
      order.orderStatus === ORDER_STATUS.Settled ||
      order.orderStatus === ORDER_STATUS.Expired ||
      order.orderStatus === ORDER_STATUS.Invalid
    ) {
      return
    }

    const timer = setInterval(() => {
      init(String(id), { silent: true })
    }, 20_000)

    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, order?.orderStatus])

  useEffect(() => {
    if (!order?.expirationAt) {
      setCountdownVal('')
      return
    }

    const tick = () => {
      const remaining = new Date(order.expirationAt).getTime() - Date.now()
      if (remaining <= 0) {
        setCountdownVal('00:00')
        setCountdownUrgent(true)
        return
      }
      const totalSeconds = Math.floor(remaining / 1000)
      const minutes = Math.floor(totalSeconds / 60)
      const seconds = totalSeconds % 60
      setCountdownVal(`${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`)
      setCountdownUrgent(totalSeconds <= 5 * 60)
    }

    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [order?.expirationAt])

  const onClickCrypto = () => {
    if (!order) return
    applyPaymentMethod(order, false)
  }

  const onClickBtcLn = () => {
    if (!order) return
    applyPaymentMethod(order, true)
  }

  const copyToClipboard = async (text: string, key: string) => {
    if (!text) return
    await navigator.clipboard.writeText(text)
    setCopiedKey(key)
    showSnack('success', t('public.invoice.copied'))
    window.setTimeout(() => setCopiedKey(''), 1600)
  }

  const fiatSymbol = CURRENCY_SYMBOLS[String(order?.currency)] || ''
  const canPay =
    order &&
    order.orderStatus !== ORDER_STATUS.Settled &&
    order.orderStatus !== ORDER_STATUS.Expired &&
    order.orderStatus !== ORDER_STATUS.Invalid

  const tokenMeta = useMemo(() => {
    if (!order) return null
    try {
      return FindTokenByChainIdsAndSymbol(
        GetChainIds(order.network === 1, Number(order.chainId)),
        order.crypto as COINS
      )
    } catch {
      return null
    }
  }, [order])

  const brandColor =
    order?.storeBrandColor && /^#[0-9A-Fa-f]{3,8}$/.test(order.storeBrandColor)
      ? order.storeBrandColor
      : undefined

  if (loading && !order) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 px-4">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">{t('public.invoice.loading')}</p>
      </div>
    )
  }

  if (error && !order) {
    const isRateLimited = /too many requests/i.test(error)
    const isAuthError = /access token|forbidden|unauthorized|invalid or missing/i.test(error)

    return (
      <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
          <XCircle className="h-7 w-7 text-destructive" />
        </div>
        <div>
          <h1 className="text-xl font-semibold">
            {isRateLimited ? t('public.invoice.rateLimited') : t('public.invoice.unableOpen')}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{error}</p>
          {isRateLimited ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {t('public.common.rateLimitedPollHint')}
            </p>
          ) : isAuthError ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {t('public.common.checkoutAccessTokenHint')}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="outline" onClick={() => id && init(String(id))}>
            {t('public.common.tryAgain')}
          </Button>
          {isAuthError ? (
            <Button asChild>
              <Link href="/login">{t('auth.signIn')}</Link>
            </Button>
          ) : null}
        </div>
      </div>
    )
  }

  if (!order) return null

  return (
    <div className="pb-16 pt-4">
      {order.storeCustomCssUrl ? (
        <Head>
          <link rel="stylesheet" href={order.storeCustomCssUrl} />
        </Head>
      ) : null}

      <div
        className="mx-auto max-w-5xl px-4"
        style={
          brandColor
            ? { borderTop: `4px solid ${brandColor}`, paddingTop: '1.25rem' }
            : undefined
        }
      >
        {order.network === 2 && (
          <Alert className="mb-4 border-amber-200 bg-amber-50 text-amber-900">
            <AlertTriangle className="h-4 w-4 !text-amber-600" />
            <AlertTitle>{t('public.invoice.testnetBannerTitle')}</AlertTitle>
            <AlertDescription className="text-amber-800">
              {t('public.invoice.testnetBannerDesc')}
              <Link href="/freecoin" className="font-medium underline underline-offset-2">
                {t('public.invoice.getTestCoins')}
              </Link>
            </AlertDescription>
          </Alert>
        )}

        {order.orderStatus === ORDER_STATUS.Settled && (
          <Alert className="mb-4 border-emerald-200 bg-emerald-50 text-emerald-900">
            <CheckCircle2 className="h-4 w-4 !text-emerald-600" />
            <AlertTitle>{t('public.invoice.settledTitle')}</AlertTitle>
            <AlertDescription>{t('public.invoice.settledDesc')}</AlertDescription>
          </Alert>
        )}

        {order.orderStatus === ORDER_STATUS.Expired && (
          <Alert className="mb-4 border-amber-200 bg-amber-50 text-amber-900">
            <Clock3 className="h-4 w-4 !text-amber-600" />
            <AlertTitle>{t('public.invoice.expiredTitle')}</AlertTitle>
            <AlertDescription>{t('public.invoice.expiredDesc')}</AlertDescription>
          </Alert>
        )}

        {order.orderStatus === ORDER_STATUS.Invalid && (
          <Alert variant="destructive" className="mb-4">
            <XCircle className="h-4 w-4" />
            <AlertTitle>{t('public.invoice.invalidTitle')}</AlertTitle>
            <AlertDescription>{t('public.invoice.invalidDesc')}</AlertDescription>
          </Alert>
        )}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {order.storeLogoUrl ? (
              <Image
                alt={order.storeName || t('public.invoice.store')}
                src={order.storeLogoUrl}
                width={120}
                height={40}
                className="h-10 w-auto max-w-[140px] object-contain"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                <StoreIcon className="h-5 w-5 text-muted-foreground" />
              </div>
            )}
            <div className="min-w-0">
              {order.storeWebsite && /^https?:\/\//i.test(String(order.storeWebsite)) ? (
                <Link
                  href={String(order.storeWebsite)}
                  className="truncate font-semibold hover:underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  {order.storeName}
                </Link>
              ) : (
                <p className="truncate font-semibold">{order.storeName}</p>
              )}
              <p className="text-xs text-muted-foreground">
                {t('public.invoice.invoiceNumber', { id: order.orderId })}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {order.network === 2 && (
              <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">
                {t('public.common.testMode')}
              </Badge>
            )}
            <Badge variant="outline" className={cn('font-medium', statusTone(order.orderStatus))}>
              {tPaymentLabel(t, order.orderStatus)}
            </Badge>
            {canPay && countdownVal ? (
              <Badge
                variant="outline"
                className={cn(
                  'gap-1 font-mono tabular-nums',
                  countdownUrgent && 'border-amber-300 bg-amber-50 text-amber-800'
                )}
              >
                <Clock3 className="h-3.5 w-3.5" />
                {countdownVal}
              </Badge>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('public.common.paymentHelp')}
              onClick={() => setOpenDrawer(true)}
            >
              <HelpCircle className="h-5 w-5" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <Card>
            <CardHeader className="border-b">
              <CardTitle className="text-base">{t('public.invoice.detailsTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <div className="rounded-xl border bg-muted/30 px-4 py-5">
                <p className="text-sm text-muted-foreground">{t('public.invoice.amountDue')}</p>
                <p className="mt-1 text-3xl font-bold tracking-tight font-mono">
                  {/* API already rounds to on-chain token decimals — do not re-truncate (e.g. USDT→2). */}
                  {order.cryptoAmount}{' '}
                  <span className="text-2xl font-semibold font-sans">{order.crypto}</span>
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  ≈ {fiatSymbol}
                  {FormatCryptoAmount(order.amount, 2)} {order.currency}
                </p>
              </div>

              <div className="mt-5 space-y-0.5">
                <DetailRow
                  label={t('public.common.dueDate')}
                  value={
                    order.expirationAt
                      ? new Date(order.expirationAt).toLocaleString()
                      : t('public.common.noDueDate')
                  }
                />
                <DetailRow
                  label={t('public.common.description')}
                  value={order.description || '—'}
                />
                <DetailRow
                  label={t('public.invoice.exchangeRate')}
                  value={`1 ${order.crypto} = ${fiatSymbol}${FormatCryptoAmount(order.rate, 8)}`}
                />
                <DetailRow
                  label={t('public.invoice.network')}
                  value={
                    <span className="inline-flex items-center gap-1.5">
                      {GetImgSrcByChain(order.chainId as CHAINS) ? (
                        <Image
                          alt=""
                          width={16}
                          height={16}
                          src={GetImgSrcByChain(order.chainId as CHAINS)}
                          className="h-4 w-4"
                        />
                      ) : null}
                      {FindChainNamesByChains(order.chainId)}
                      {order.network === 2 ? t('public.invoice.testnetSuffix') : ''}
                    </span>
                  }
                />
              </div>

              {order.orderStatus === ORDER_STATUS.Settled && (
                <>
                  <Separator className="my-5" />
                  <p className="mb-2 text-sm font-medium">{t('public.invoice.settlement')}</p>
                  <div className="space-y-0.5">
                    <DetailRow
                      label={t('public.invoice.transaction')}
                      value={
                        order.hash ? (
                          <Link
                            target="_blank"
                            rel="noreferrer"
                            href={GetBlockchainTxUrlByChainIds(
                              order.network === 1,
                              order.chainId,
                              order.hash
                            )}
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            {OmitMiddleString(order.hash, 8)}
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        ) : (
                          '—'
                        )
                      }
                    />
                    <DetailRow
                      label={t('public.invoice.from')}
                      value={
                        order.fromAddress ? (
                          <Link
                            target="_blank"
                            rel="noreferrer"
                            href={GetBlockchainAddressUrlByChainIds(
                              order.network === 1,
                              order.chainId,
                              order.fromAddress
                            )}
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            {OmitMiddleString(order.fromAddress, 8)}
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        ) : (
                          '—'
                        )
                      }
                    />
                    <DetailRow
                      label={t('public.invoice.to')}
                      value={
                        order.toAddress ? (
                          <Link
                            target="_blank"
                            rel="noreferrer"
                            href={GetBlockchainAddressUrlByChainIds(
                              order.network === 1,
                              order.chainId,
                              order.toAddress
                            )}
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            {OmitMiddleString(order.toAddress, 8)}
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        ) : (
                          '—'
                        )
                      }
                    />
                  </div>
                </>
              )}

              {order.escrowSummary ? (
                <>
                  <Separator className="my-5" />
                  <p className="mb-2 text-sm font-medium">{t('escrowReceipt.checkoutTitle')}</p>
                  <div className="space-y-0.5" data-testid="checkout-escrow">
                    <DetailRow
                      label={t('escrowReceipt.checkoutStatus')}
                      value={t(`escrowReceipt.status.${order.escrowSummary.status}`, {
                        defaultValue: order.escrowSummary.status,
                      })}
                    />
                    {order.escrowSummary.receipts.map((r) => (
                      <DetailRow
                        key={r.receiptId}
                        label={decisionTypeLabel(t, r.type)}
                        value={
                          <Link
                            href={escrowReceiptPath(r.receiptId)}
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            {t('escrowReceipt.view')} · {formatReceiptTime(r.decidedAt)}
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        }
                      />
                    ))}
                  </div>
                </>
              ) : null}

              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
                <div className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5" />
                  {t('public.common.securedBy')}{' '}
                  <span className="font-medium text-foreground">CryptoPayServer</span>
                </div>
                <div className="inline-flex items-center gap-2">
                  <Link
                    href="https://docs.cryptopayserver.online"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline"
                  >
                    {t('public.common.terms')}
                  </Link>
                  <span>·</span>
                  <Link
                    href="https://docs.cryptopayserver.online"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline"
                  >
                    {t('public.common.privacy')}
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base">{t('public.invoice.payWithCrypto')}</CardTitle>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setOpenDialog(true)}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {t('public.common.report')}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-5 pt-5">
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">{t('public.invoice.currency')}</p>
                <div className="flex gap-2">
                  {order.crypto && (
                    <Button
                      variant={crypto === order.crypto ? 'default' : 'outline'}
                      className="flex-1 gap-2"
                      onClick={onClickCrypto}
                      disabled={!canPay && crypto !== order.crypto}
                    >
                      <Image
                        alt=""
                        width={18}
                        height={18}
                        src={GetImgSrcByCrypto(order.crypto as COINS)}
                        className="h-4.5 w-4.5"
                      />
                      {order.crypto}
                    </Button>
                  )}
                  {order.chainId === CHAINS.BITCOIN && order.lightningInvoice && (
                    <Button
                      variant={crypto === COINS.BTC_LN ? 'default' : 'outline'}
                      className="flex-1 gap-2"
                      onClick={onClickBtcLn}
                      disabled={!canPay && crypto !== COINS.BTC_LN}
                    >
                      <Image
                        alt=""
                        width={18}
                        height={18}
                        src={GetImgSrcByCrypto(COINS.BTC_LN)}
                        className="h-4.5 w-4.5"
                      />
                      {t('public.invoice.lightning')}
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">{t('public.invoice.network')}</p>
                <div className="flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium">
                  {GetImgSrcByChain(order.chainId as CHAINS) ? (
                    <Image
                      alt=""
                      width={18}
                      height={18}
                      src={GetImgSrcByChain(order.chainId as CHAINS)}
                      className="h-4.5 w-4.5"
                    />
                  ) : null}
                  {FindChainNamesByChains(order.chainId)}
                </div>
              </div>

              <div className="rounded-xl border bg-background p-5 text-center">
                {qrCode ? (
                  <div className="mx-auto inline-block rounded-2xl border bg-white p-3">
                    <QRCodeSVG
                      value={qrCode}
                      size={200}
                      imageSettings={{
                        src: GetImgSrcByCrypto(crypto as COINS),
                        width: 24,
                        height: 24,
                        excavate: true,
                      }}
                    />
                  </div>
                ) : (
                  <div className="mx-auto flex h-[200px] w-[200px] items-center justify-center rounded-2xl border bg-muted/40 text-sm text-muted-foreground">
                    {t('public.invoice.qrUnavailable')}
                  </div>
                )}

                <p className="mt-4 text-xs text-muted-foreground">
                  {t('public.invoice.sendExactly')}{' '}
                  <span className="font-medium text-foreground font-mono">
                    {order.cryptoAmount} {order.crypto}
                  </span>
                </p>

                <button
                  type="button"
                  className="mt-3 w-full break-all rounded-lg border bg-muted/30 px-3 py-2.5 font-mono text-xs transition-colors hover:bg-muted/50"
                  onClick={() => copyToClipboard(destinationAddress, 'addr')}
                  disabled={!destinationAddress}
                >
                  {destinationAddress
                    ? OmitMiddleString(destinationAddress, 14)
                    : t('public.invoice.noDestination')}
                </button>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button
                    className="gap-1.5"
                    onClick={() => copyToClipboard(destinationAddress, 'addr')}
                    disabled={!destinationAddress}
                  >
                    {copiedKey === 'addr' ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    {copiedKey === 'addr'
                      ? t('public.invoice.copied')
                      : t('public.invoice.copyAddress')}
                  </Button>

                  {canPay &&
                  crypto !== COINS.BTC_LN &&
                  IsEvmWalletConnectChain(Number(order.chainId) as CHAINS) ? (
                    <WalletConnectButton
                      network={Number(order.network)}
                      chainId={Number(order.chainId)}
                      address={String(order.destinationAddress)}
                      contractAddress={tokenMeta?.contractAddress}
                      decimals={tokenMeta?.decimals}
                      value={String(order.cryptoAmount)}
                      buttonSize="default"
                      buttonVariant="outline"
                      fullWidth
                    />
                  ) : (
                    <Button
                      variant="outline"
                      className="gap-1.5"
                      onClick={() => copyToClipboard(qrCode, 'qr')}
                      disabled={!qrCode}
                    >
                      {copiedKey === 'qr' ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      {copiedKey === 'qr'
                        ? t('public.invoice.copied')
                        : t('public.invoice.copyPaymentUri')}
                    </Button>
                  )}
                </div>

                {process.env.NEXT_PUBLIC_INVOICE_USDC_FUNDING === 'bitpont' &&
                  canPay &&
                  !loading &&
                  !error &&
                  typeof id === 'string' &&
                  id === String(order.orderId) &&
                  crypto === order.crypto &&
                  destinationAddress === order.destinationAddress &&
                  countdownVal &&
                  countdownVal !== '00:00' && (
                    <UsdcFundingHelp
                      key={id}
                      order={order}
                      contract={tokenMeta?.contractAddress}
                      refresh={async () => {
                        const response = await axios.get<
                          unknown,
                          { result: boolean; data: OrderType }
                        >(Http.find_invoice_by_id, {
                          params: { id, t: accessToken },
                          headers: { 'Cache-Control': 'no-cache' },
                          timeout: 10_000,
                        })
                        return response.result ? response.data : undefined
                      }}
                    />
                  )}

                {!canPay && (
                  <p className="mt-4 text-xs text-muted-foreground">
                    {t('public.invoice.paymentsClosed')}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <HelpDrawer openDrawer={openDrawer} setOpenDrawer={setOpenDrawer} />
        <ReportPaymentDialog openDialog={openDialog} setOpenDialog={setOpenDialog} />
      </div>
    </div>
  )
}

export default InvoiceDetails
