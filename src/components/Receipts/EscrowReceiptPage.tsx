import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import {
  AlertTriangle,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Loader2,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useSnackPresistStore } from '@/lib/store'
import type { CHAINS } from '@/packages/constants/blockchain'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { tPaymentLabel } from '@/utils/payments-i18n'
import { GetBlockchainAddressUrlByChainIds, GetBlockchainTxUrlByChainIds } from '@/utils/web3'
import {
  ESCROW_RECEIPT_MAX_BYTES,
  escrowReceiptPath,
  isEscrowReceiptId,
  verifyEscrowReceipt,
  type EscrowReceiptEnvelope,
  type EscrowReceiptPayload,
  type EscrowReceiptVerification,
} from '@/utils/escrow-receipt'
import { copyText, decisionTypeLabel, downloadReceipt, formatReceiptTime } from './shared'

type LivePayout = { role: string; payoutId: string; status: string; tx: string | null }
type KeyTrust = 'checking' | 'trusted' | 'unknown' | 'unavailable'

type Checked = {
  envelope: EscrowReceiptEnvelope | null
  result: EscrowReceiptVerification
  payouts: LivePayout[]
  source: 'link' | 'file'
}

const text = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : ''

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-1 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
    <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
    <dd className="min-w-0 break-words text-sm sm:text-right">{children || '—'}</dd>
  </div>
)

function ChainValue({
  payload,
  value,
  kind,
}: {
  payload: EscrowReceiptPayload
  value: unknown
  kind: 'tx' | 'address'
}) {
  const v = text(value)
  if (!v) return <>—</>
  const isMainnet = payload.invoice.network === 'mainnet'
  const chain = Number(payload.invoice.chain_id) as CHAINS
  const safe = encodeURIComponent(v)
  const href =
    kind === 'tx'
      ? GetBlockchainTxUrlByChainIds(isMainnet, chain, safe)
      : GetBlockchainAddressUrlByChainIds(isMainnet, chain, safe)
  if (!href || !/^https:\/\//.test(href)) return <span className="break-all font-mono text-xs">{v}</span>
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="break-all font-mono text-xs text-primary hover:underline"
    >
      {v}
      <ExternalLink className="ml-1 inline h-3 w-3" />
    </a>
  )
}

export default function EscrowReceiptPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const id = typeof router.query.id === 'string' ? router.query.id : ''

  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [checked, setChecked] = useState<Checked | null>(null)
  const [trust, setTrust] = useState<KeyTrust>('checking')
  const [input, setInput] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  useEffect(() => {
    setChecked(null)
    setLoadError('')
    if (!id) return
    let cancelled = false
    setLoading(true)
    axios
      .get(Http.find_escrow_receipt, { params: { id } })
      .then((response: any) => {
        if (cancelled) return
        if (!response.result || !response.data?.receipt) {
          setLoadError(t('escrowReceipt.notFound'))
          return
        }
        const envelope = response.data.receipt as EscrowReceiptEnvelope
        let result = verifyEscrowReceipt(envelope)
        if (result.valid && result.payload.receipt_id !== id) {
          result = { valid: false, error: 'malformed' }
        }
        setChecked({ envelope, result, payouts: response.data.payouts || [], source: 'link' })
      })
      .catch((e) => {
        if (!cancelled) setLoadError(getApiErrorMessage(e))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the id changes
  }, [id])

  const valid = checked?.result.valid ? checked.result : null

  useEffect(() => {
    if (!valid) return
    let cancelled = false
    setTrust('checking')
    axios
      .get(Http.find_escrow_receipt_keys, { params: { store_id: text(valid.payload.store.id) } })
      .then((response: any) => {
        if (cancelled) return
        const keys: Array<{ keyId: string }> = response.result ? response.data?.keys || [] : []
        setTrust(keys.some((k) => k.keyId === valid.keyId) ? 'trusted' : 'unknown')
      })
      .catch(() => {
        if (!cancelled) setTrust('unavailable')
      })
    return () => {
      cancelled = true
    }
  }, [valid])

  const checkInput = useCallback(async (raw: string) => {
    let parsed: unknown = null
    try {
      parsed = raw.length <= ESCROW_RECEIPT_MAX_BYTES * 2 ? JSON.parse(raw) : null
    } catch {
      parsed = null
    }
    const result = verifyEscrowReceipt(parsed)
    const next: Checked = {
      envelope: result.valid ? (parsed as EscrowReceiptEnvelope) : null,
      result,
      payouts: [],
      source: 'file',
    }
    setLoadError('')
    setChecked(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })

    // Attach live payout status only when this server holds the identical receipt.
    if (!result.valid || !isEscrowReceiptId(result.payload.receipt_id)) return
    try {
      const response: any = await axios.get(Http.find_escrow_receipt, {
        params: { id: result.payload.receipt_id },
      })
      if (response.result && response.data?.receipt?.payload_sha256 === result.payloadSha256) {
        setChecked((current) =>
          current === next ? { ...next, payouts: response.data.payouts || [] } : current
        )
      }
    } catch {
      // Live status is optional.
    }
  }, [])

  const onFile = async (file: File | undefined) => {
    if (!file) return
    const raw = file.size > ESCROW_RECEIPT_MAX_BYTES * 2 ? '' : await file.text()
    setInput(raw)
    if (fileRef.current) fileRef.current.value = ''
    await checkInput(raw)
  }

  const onCopy = async (value: string, message: string) => {
    const ok = await copyText(value)
    setSnackSeverity(ok ? 'success' : 'error')
    setSnackMessage(ok ? message : t('common.copyFailed'))
    setSnackOpen(true)
  }

  const payload = valid?.payload
  const crypto = text(payload?.invoice.crypto)
  const storeName = text(payload?.store.name) || `#${text(payload?.store.id)}`

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 pb-16 pt-8">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted">
          <FileCheck2 className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t('escrowReceipt.pageTitle')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('escrowReceipt.pageDesc')}</p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          {t('common.loading')}
        </div>
      ) : null}

      {loadError ? (
        <Alert variant="destructive">
          <XCircle className="h-4 w-4" />
          <AlertTitle>{t('escrowReceipt.unableOpen')}</AlertTitle>
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      ) : null}

      {checked && !checked.result.valid ? (
        <Alert variant="destructive" data-testid="receipt-invalid">
          <XCircle className="h-4 w-4" />
          <AlertTitle>{t('escrowReceipt.invalidTitle')}</AlertTitle>
          <AlertDescription>{t(`escrowReceipt.errors.${checked.result.error}`)}</AlertDescription>
        </Alert>
      ) : null}

      {checked && valid && payload ? (
        <>
          {trust === 'checking' ? (
            <Alert>
              <Loader2 className="h-4 w-4 animate-spin" />
              <AlertTitle>{t('escrowReceipt.checkingKey')}</AlertTitle>
            </Alert>
          ) : trust === 'trusted' ? (
            <Alert
              data-testid="receipt-valid"
              className="border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100"
            >
              <ShieldCheck className="h-4 w-4 !text-emerald-600" />
              <AlertTitle>{t('escrowReceipt.validTitle')}</AlertTitle>
              <AlertDescription className="text-emerald-800 dark:text-emerald-200">
                {t('escrowReceipt.validDesc', { store: storeName })}
              </AlertDescription>
            </Alert>
          ) : (
            <Alert
              data-testid="receipt-untrusted"
              className="border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
            >
              <AlertTriangle className="h-4 w-4 !text-amber-600" />
              <AlertTitle>{t('escrowReceipt.untrustedTitle')}</AlertTitle>
              <AlertDescription className="text-amber-800 dark:text-amber-200">
                {trust === 'unknown'
                  ? t('escrowReceipt.unknownKeyDesc')
                  : t('escrowReceipt.keyUnavailableDesc')}
              </AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader className="border-b">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">
                  {decisionTypeLabel(t, payload.type, payload.phase)}
                </CardTitle>
                <div className="flex flex-wrap gap-2">
                  {payload.invoice.network !== 'mainnet' ? (
                    <Badge variant="outline" className="border-amber-300 text-amber-700">
                      {t('public.common.testMode')}
                    </Badge>
                  ) : null}
                  {payload.type === 'refund' ? (
                    <Badge variant="secondary">
                      {payload.full_refund
                        ? t('escrowReceipt.fullRefund')
                        : t('escrowReceipt.partialRefund')}
                    </Badge>
                  ) : null}
                </div>
              </div>
              <p className="pt-2 font-mono text-2xl font-bold tracking-tight">
                {text(payload.amount)} <span className="font-sans text-lg">{crypto}</span>
              </p>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-border/60">
                <Row label={t('escrowReceipt.store')}>{storeName}</Row>
                <Row label={t('escrowReceipt.decidedAt')}>
                  {formatReceiptTime(text(payload.decision.decided_at))}
                </Row>
                <Row label={t('escrowReceipt.decidedBy')}>
                  {payload.decision.channel === 'api'
                    ? t('escrowReceipt.channelApi')
                    : t('escrowReceipt.channelDashboard', {
                        role: text(payload.decision.role) || 'Staff',
                      })}
                </Row>
                <Row label={t('escrowReceipt.reason')}>
                  <span className="whitespace-pre-wrap">
                    {text(payload.decision.reason) || t('escrowReceipt.noReason')}
                  </span>
                </Row>
                <Row label={t('escrowReceipt.reference')}>
                  <span className="break-all font-mono text-xs">{text(payload.operation_id)}</span>
                </Row>
                {typeof payload.platform_fee_bps === 'number' ? (
                  <Row label={t('escrowReceipt.platformFee')}>
                    {`${payload.platform_fee_bps / 100}%`}
                  </Row>
                ) : null}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('escrowReceipt.payoutsTitle')}</CardTitle>
              <CardDescription>{t('escrowReceipt.payoutsDesc')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {payload.payouts.map((p, i) => {
                const live = checked.payouts.find((l) => l.payoutId === p.payout_id)
                return (
                  <div key={i} className="rounded-lg border px-3 py-1">
                    <dl className="divide-y divide-border/60">
                      <Row label={t(`escrowReceipt.roles.${text(p.role)}`, { defaultValue: text(p.role) })}>
                        <span className="font-mono font-medium">
                          {text(p.amount)} {crypto}
                        </span>
                      </Row>
                      <Row label={t('escrowReceipt.address')}>
                        <ChainValue payload={payload} value={p.address} kind="address" />
                      </Row>
                      {live ? (
                        <>
                          <Row label={t('escrowReceipt.liveStatus')}>
                            {tPaymentLabel(t, live.status)}
                          </Row>
                          {live.tx ? (
                            <Row label={t('escrowReceipt.liveTx')}>
                              <ChainValue payload={payload} value={live.tx} kind="tx" />
                            </Row>
                          ) : null}
                        </>
                      ) : null}
                    </dl>
                  </div>
                )
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('escrowReceipt.paymentTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-border/60">
                <Row label={t('escrowReceipt.invoice')}>
                  <span className="font-mono text-xs">#{text(payload.invoice.order_id)}</span>
                </Row>
                <Row label={t('escrowReceipt.paid')}>
                  {`${text(payload.invoice.crypto_amount)} ${crypto} (${text(payload.invoice.fiat_amount)} ${text(payload.invoice.fiat_currency)})`}
                </Row>
                <Row label={t('escrowReceipt.network')}>{text(payload.invoice.chain)}</Row>
                <Row label={t('escrowReceipt.paymentTx')}>
                  <ChainValue payload={payload} value={payload.invoice.payment_tx} kind="tx" />
                </Row>
                <Row label={t('escrowReceipt.paidFrom')}>
                  <ChainValue payload={payload} value={payload.invoice.paid_from} kind="address" />
                </Row>
                <Row label={t('escrowReceipt.paidTo')}>
                  <ChainValue payload={payload} value={payload.invoice.paid_to} kind="address" />
                </Row>
                <Row label={t('escrowReceipt.heldAt')}>
                  {formatReceiptTime(text(payload.invoice.held_at))}
                </Row>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('escrowReceipt.proofTitle')}</CardTitle>
              <CardDescription>{t('escrowReceipt.proofDesc')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="space-y-3">
                {[
                  [t('escrowReceipt.keyId'), valid.keyId],
                  [t('escrowReceipt.hash'), valid.payloadSha256],
                  ...(text(payload.previous_receipt_sha256)
                    ? [[t('escrowReceipt.previousHash'), text(payload.previous_receipt_sha256)]]
                    : []),
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="break-all font-mono text-xs">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() =>
                    checked.envelope && downloadReceipt(checked.envelope, payload.receipt_id)
                  }
                >
                  <Download className="h-4 w-4" />
                  {t('escrowReceipt.download')}
                </Button>
                {checked.source === 'link' ? (
                  <Button
                    variant="outline"
                    onClick={() =>
                      void onCopy(
                        `${window.location.origin}${escrowReceiptPath(id)}`,
                        t('escrowReceipt.linkCopied')
                      )
                    }
                  >
                    <Copy className="h-4 w-4" />
                    {t('escrowReceipt.copyLink')}
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('escrowReceipt.checkTitle')}</CardTitle>
          <CardDescription>{t('escrowReceipt.checkDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Label htmlFor="receipt-input" className="sr-only">
            {t('escrowReceipt.checkTitle')}
          </Label>
          <Textarea
            id="receipt-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('escrowReceipt.checkPlaceholder')}
            className="max-h-60 min-h-24 font-mono text-xs md:text-xs"
            spellCheck={false}
          />
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
              <Upload className="h-4 w-4" />
              {t('escrowReceipt.chooseFile')}
            </Button>
            <Button disabled={!input.trim()} onClick={() => void checkInput(input)}>
              {t('common.verify')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
