import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import Link from 'next/link'
import { FileSignature, Loader2, Shield, Unlock, Undo2, Wand2 } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NumericInput } from '@/components/ui/numeric-input'
import { Textarea } from '@/components/ui/textarea'
import { ESCROW_REASON_MAX_LENGTH } from '@/utils/escrow-receipt'
import EscrowDecisionList from './EscrowDecisionList'
import {
  DEPOSIT_MODE,
  ESCROW_STATUS,
  ORDER_STATUS,
  PAYOUT_PROPOSAL_STATUS,
} from '@/packages/constants'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { OmitMiddleString } from '@/utils/strings'
import type { OrderType } from '@/utils/types'
import { promptAccountPassword, promptWalletPasswordIfNeeded } from '@/utils/wallet-password'
import { useShallow } from 'zustand/react/shallow'
import { GuideChecklist } from '@/components/Guide/GuideChecklist'
import { isEvmCreate2Chain } from '@/lib/create2/supported'
import { needsCreate2Factory } from '@/lib/escrow/chain-capabilities'

type SweepProposalRow = {
  id: number
  step: string
  proposalStatus: string
  threshold: number
  signatureCount: number
  tx: string | null
  lastError: string | null
}

type Props = {
  order: OrderType
  onUpdated: () => void | Promise<void>
}

function newOpId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function escrowBadge(status: string | null | undefined, t: TFunction) {
  const s = String(status || ESCROW_STATUS.None).toLowerCase()
  if (s === ESCROW_STATUS.Held) {
    return (
      <Badge className="bg-amber-500/10 text-amber-700 border-amber-200 hover:bg-amber-500/20">
        {t('payments.invoices.escrow.badgeHeld')}
      </Badge>
    )
  }
  if (s === ESCROW_STATUS.Released) {
    return (
      <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-200 hover:bg-emerald-500/20">
        {t('payments.invoices.escrow.badgeReleased')}
      </Badge>
    )
  }
  if (s === ESCROW_STATUS.Refunded) {
    return <Badge variant="destructive">{t('payments.invoices.escrow.badgeRefunded')}</Badge>
  }
  return <Badge variant="secondary">{t('payments.invoices.escrow.badgeNone')}</Badge>
}

const DetailRow = ({ label, value }: { label: React.ReactNode; value: React.ReactNode }) => (
  <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
    <span className="text-muted-foreground text-xs sm:text-sm font-medium shrink-0">{label}</span>
    <div className="text-foreground text-sm text-left sm:text-right font-normal">{value || '—'}</div>
  </div>
)

export default function InvoiceEscrowPanel({ order, onUpdated }: Props) {
  const { t } = useTranslation()
  const status = String(order.escrowStatus || ESCROW_STATUS.None).toLowerCase()
  const isSettled =
    order.orderStatus === ORDER_STATUS.Settled || Number(order.paid) === 1
  const showPanel =
    status === ESCROW_STATUS.Held ||
    status === ESCROW_STATUS.Released ||
    status === ESCROW_STATUS.Refunded ||
    (isSettled && status !== ESCROW_STATUS.None)

  const { storeId } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
    }))
  )
  const { userId } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
    }))
  )
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const [releaseOpen, setReleaseOpen] = useState(false)
  const [refundOpen, setRefundOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [reason, setReason] = useState('')
  const [decisionVersion, setDecisionVersion] = useState(0)

  const [releaseId, setReleaseId] = useState('')
  const [beneficiaryAddress, setBeneficiaryAddress] = useState('')
  const [createPayouts, setCreatePayouts] = useState(true)
  const [queueSweep, setQueueSweep] = useState(true)

  const [refundId, setRefundId] = useState('')
  const [refundAmount, setRefundAmount] = useState('')
  const [refundAddress, setRefundAddress] = useState('')
  const [createRefundPayout, setCreateRefundPayout] = useState(false)
  const [postReleaseRefund, setPostReleaseRefund] = useState(false)
  const [sweepProposals, setSweepProposals] = useState<SweepProposalRow[]>([])
  const [signerByProposal, setSignerByProposal] = useState<Record<number, string>>({})

  const feeLabel = useMemo(() => {
    const bps = Number(order.platformFeeBps)
    if (!Number.isFinite(bps)) return '—'
    const platform = (bps / 100).toFixed(bps % 100 === 0 ? 0 : 2)
    const beneficiary = ((10000 - bps) / 100).toFixed((10000 - bps) % 100 === 0 ? 0 : 2)
    return `${bps} bps (${platform}% / ${beneficiary}%)`
  }, [order.platformFeeBps])

  const depositMode = String(order.depositMode || DEPOSIT_MODE.Fixed).toLowerCase()
  const networkId = Number(order.network) === 1 ? 1 : 2

  const loadSweepProposals = useCallback(async () => {
    if (depositMode !== DEPOSIT_MODE.Create2 || !order.orderId) return
    try {
      const response: any = await axios.get(Http.find_multisig_deposit_sweep_proposals, {
        params: {
          store_id: order.storeId || storeId,
          order_id: order.orderId,
          network: networkId,
        },
      })
      if (response.result) {
        setSweepProposals((response.data || []) as SweepProposalRow[])
      }
    } catch {
      // non-blocking
    }
  }, [depositMode, networkId, order.orderId, order.storeId, storeId])

  useEffect(() => {
    if (showPanel) void loadSweepProposals()
  }, [showPanel, loadSweepProposals])

  if (!showPanel) return null

  const canAct = status === ESCROW_STATUS.Held && isSettled
  const canPostReleaseRefund = status === ESCROW_STATUS.Released && isSettled

  const openRelease = () => {
    setReleaseId(newOpId('rel'))
    setReason('')
    setBeneficiaryAddress(String(order.beneficiaryAddress || '').trim())
    setCreatePayouts(true)
    setQueueSweep(depositMode === DEPOSIT_MODE.Create2)
    setReleaseOpen(true)
  }

  const openRefund = (opts?: { postRelease?: boolean }) => {
    setPostReleaseRefund(!!opts?.postRelease)
    setRefundId(newOpId(opts?.postRelease ? 'prref' : 'ref'))
    setRefundAmount('')
    setReason('')
    setRefundAddress(String(order.fromAddress || '').trim())
    setCreateRefundPayout(!!opts?.postRelease)
    setRefundOpen(true)
  }

  const onProposeMultisigSweep = async () => {
    try {
      setSubmitting(true)
      const response: any = await axios.post(Http.propose_multisig_deposit_sweep, {
        store_id: order.storeId || storeId,
        user_id: userId,
        order_id: order.orderId,
      })
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(
          response.data?.completed
            ? t('payments.invoices.escrow.snack.create2Done')
            : `Multisig ${response.data?.step || 'sweep'} proposal #${response.data?.proposalId} ready for signatures`
        )
        setSnackOpen(true)
        await loadSweepProposals()
        await onUpdated()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('payments.invoices.escrow.snack.proposeFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setSubmitting(false)
    }
  }

  const onSignSweepProposal = async (row: SweepProposalRow) => {
    const signer = String(signerByProposal[row.id] || '').trim()
    if (!signer) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.escrow.snack.signerRequired'))
      setSnackOpen(true)
      return
    }
    try {
      setSubmitting(true)
      const accountPassword = await promptAccountPassword(
        t('payments.invoices.escrow.snack.signAccountPassword')
      )
      if (accountPassword === null) return

      let response: any = await axios.post(Http.sign_multisig_deposit_sweep, {
        store_id: order.storeId || storeId,
        proposal_id: row.id,
        signer_address: signer,
        account_password: accountPassword,
      })
      if (!response.result && response.data?.needsWalletPassword && response.data?.walletId) {
        const walletPassword = await promptWalletPasswordIfNeeded(Number(response.data.walletId))
        if (walletPassword === null) return
        response = await axios.post(Http.sign_multisig_deposit_sweep, {
          store_id: order.storeId || storeId,
          proposal_id: row.id,
          signer_address: signer,
          account_password: accountPassword,
          wallet_password: walletPassword,
        })
      }
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(
          `Signed proposal #${row.id} (${response.data?.signatureCount}/${response.data?.threshold})`
        )
        setSnackOpen(true)
        await loadSweepProposals()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('payments.invoices.escrow.snack.signFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setSubmitting(false)
    }
  }

  const onBroadcastSweepProposal = async (row: SweepProposalRow) => {
    try {
      setSubmitting(true)
      const isEvm = isEvmCreate2Chain(order.chainId)
      let accountPassword: string | null = null
      let walletPassword: string | null = null
      if (isEvm) {
        accountPassword = await promptAccountPassword(
          t('payments.invoices.escrow.snack.broadcastAccountPassword')
        )
        if (accountPassword === null) return
        const preview: any = await axios.get(Http.preview_create2_deploy, {
          params: {
            store_id: order.storeId || storeId,
            user_id: userId,
            network: networkId,
            chain_id: order.chainId,
          },
        })
        const walletId = Number(preview?.data?.walletId || 0)
        if (walletId) {
          walletPassword = await promptWalletPasswordIfNeeded(walletId)
          if (walletPassword === null) return
        }
      }
      let response: any = await axios.post(Http.broadcast_multisig_deposit_sweep, {
        store_id: order.storeId || storeId,
        proposal_id: row.id,
        account_password: accountPassword,
        wallet_password: walletPassword,
      })
      if (!response.result && response.data?.needsWalletPassword && response.data?.walletId) {
        walletPassword = await promptWalletPasswordIfNeeded(Number(response.data.walletId))
        if (walletPassword === null) return
        response = await axios.post(Http.broadcast_multisig_deposit_sweep, {
          store_id: order.storeId || storeId,
          proposal_id: row.id,
          account_password: accountPassword,
          wallet_password: walletPassword,
        })
      }
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(
          response.data?.nextStep
            ? `Deploy broadcast (${response.data?.txHash}). Propose the sweep step next.`
            : `Sweep broadcast ${response.data?.txHash || ''}`
        )
        setSnackOpen(true)
        await loadSweepProposals()
        await onUpdated()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('payments.invoices.escrow.snack.broadcastFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setSubmitting(false)
    }
  }

  const onBroadcastSweep = async () => {
    try {
      setSubmitting(true)
      const factoryChain = needsCreate2Factory(order.chainId)
      let walletId = 0
      if (factoryChain) {
        const preview: any = await axios.get(Http.preview_create2_deploy, {
          params: {
            store_id: order.storeId || storeId,
            user_id: userId,
            network: networkId,
            chain_id: order.chainId,
          },
        })
        walletId = Number(preview?.data?.walletId || 0)
        if (!preview?.result || !walletId) {
          setSnackSeverity('error')
          setSnackMessage(
            preview?.message || t('payments.invoices.escrow.snack.tronTreasuryFailed')
          )
          setSnackOpen(true)
          return
        }
      }

      const accountPassword = await promptAccountPassword(
        t('payments.invoices.escrow.snack.broadcastAccountPassword')
      )
      if (accountPassword === null) return

      let walletPassword: string | null = ''
      if (walletId) {
        walletPassword = await promptWalletPasswordIfNeeded(walletId)
        if (walletPassword === null) return
      }

      let response: any = await axios.post(
        Http.execute_deposit_sweep_job,
        {
          store_id: order.storeId || storeId,
          user_id: userId,
          order_id: order.orderId,
          network: networkId,
          account_password: accountPassword,
          wallet_password: walletPassword,
        },
        { timeout: 180_000 }
      )
      if (!response.result && response.data?.needsWalletPassword && response.data?.walletId) {
        walletPassword = await promptWalletPasswordIfNeeded(Number(response.data.walletId))
        if (walletPassword === null) return
        response = await axios.post(
          Http.execute_deposit_sweep_job,
          {
            store_id: order.storeId || storeId,
            user_id: userId,
            order_id: order.orderId,
            network: networkId,
            account_password: accountPassword,
            wallet_password: walletPassword,
          },
          { timeout: 180_000 }
        )
      }
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(
          response.data?.skippedEmpty
            ? t('payments.invoices.escrow.snack.depositEmpty')
            : `Deposit sweep completed${
                response.data?.sweepTxId ? ` (${response.data.sweepTxId})` : ''
              }`
        )
        setSnackOpen(true)
        await onUpdated()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('payments.invoices.escrow.snack.sweepBroadcastFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setSubmitting(false)
    }
  }

  const onRelease = async () => {
    const beneficiary = beneficiaryAddress.trim()
    if (!beneficiary) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.escrow.snack.beneficiaryRequired'))
      setSnackOpen(true)
      return
    }
    if (!releaseId.trim()) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.escrow.snack.releaseIdRequired'))
      setSnackOpen(true)
      return
    }
    if (!reason.trim()) {
      setSnackSeverity('error')
      setSnackMessage(t('escrowReceipt.reasonRequired'))
      setSnackOpen(true)
      return
    }

    try {
      setSubmitting(true)
      const response: any = await axios.post(Http.release_invoice_escrow, {
        store_id: order.storeId || storeId,
        user_id: userId,
        order_id: order.orderId,
        release_id: releaseId.trim(),
        reason: reason.trim(),
        beneficiary_address: beneficiary,
        create_payouts: createPayouts ? 1 : 2,
        queue_sweep: queueSweep ? 1 : 2,
      })
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(
          response.data?.idempotent
            ? t('payments.invoices.escrow.snack.releaseIdempotent')
            : t('payments.invoices.escrow.snack.releaseSuccess')
        )
        setSnackOpen(true)
        setReleaseOpen(false)
        setDecisionVersion((v) => v + 1)
        await onUpdated()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('payments.invoices.escrow.snack.releaseFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setSubmitting(false)
    }
  }

  const onRefund = async () => {
    if (!refundId.trim()) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.escrow.snack.refundIdRequired'))
      setSnackOpen(true)
      return
    }
    if (!reason.trim()) {
      setSnackSeverity('error')
      setSnackMessage(t('escrowReceipt.reasonRequired'))
      setSnackOpen(true)
      return
    }

    try {
      setSubmitting(true)
      const body: Record<string, unknown> = {
        store_id: order.storeId || storeId,
        user_id: userId,
        order_id: order.orderId,
        refund_id: refundId.trim(),
        reason: reason.trim(),
        create_payout: postReleaseRefund || createRefundPayout ? 1 : 2,
      }
      if (postReleaseRefund) body.allow_post_release = 1
      if (refundAmount.trim()) body.crypto_amount = refundAmount.trim()
      if (refundAddress.trim()) body.refund_address = refundAddress.trim()

      const response: any = await axios.post(Http.refund_invoice_escrow, body)
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(
          response.data?.idempotent
            ? t('payments.invoices.escrow.snack.refundIdempotent')
            : response.data?.phase === 'post_release'
              ? response.data?.full
                ? t('payments.invoices.escrow.snack.refundPostFull')
                : t('payments.invoices.escrow.snack.refundPostTreasury')
              : response.data?.full
                ? t('payments.invoices.escrow.snack.refundFull')
                : t('payments.invoices.escrow.snack.refundPartial')
        )
        setSnackOpen(true)
        setRefundOpen(false)
        setDecisionVersion((v) => v + 1)
        await onUpdated()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('payments.invoices.escrow.snack.refundFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Card className="border-amber-500/20">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="text-lg font-semibold flex items-center gap-2">
                <Shield className="h-4 w-4 text-amber-600" />
                {t('payments.invoices.escrow.title')}
              </CardTitle>
              <CardDescription>{t('payments.invoices.escrow.cardDesc')}</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {escrowBadge(status, t)}
              <Badge variant="outline" className="font-normal">
                {depositMode === DEPOSIT_MODE.Create2
                  ? t('payments.invoices.escrow.depositCreate2')
                  : t('payments.invoices.escrow.depositFixed')}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <GuideChecklist
            guideId={`invoice-escrow-${order.orderId}`}
            storeId={storeId}
            compact
            title={t('payments.invoices.escrow.guideTitle')}
            description={t('payments.invoices.escrow.guideDesc')}
            steps={[
              {
                id: 'held',
                title: t('payments.invoices.escrow.guideHeld'),
                description: t('payments.invoices.escrow.guideHeldDesc'),
                done: String(status).toLowerCase() === ESCROW_STATUS.Held ||
                  String(status).toLowerCase() === ESCROW_STATUS.Released ||
                  String(status).toLowerCase() === ESCROW_STATUS.Refunded,
                markable: true,
              },
              {
                id: 'sweep',
                title: t('payments.invoices.escrow.guideSweep'),
                description: t('payments.invoices.escrow.guideSweepDesc'),
                done: depositMode !== DEPOSIT_MODE.Create2,
                markable: true,
              },
              {
                id: 'release',
                title: t('payments.invoices.escrow.guideRelease'),
                description: t('payments.invoices.escrow.guideReleaseDesc'),
                done:
                  String(status).toLowerCase() === ESCROW_STATUS.Released ||
                  String(status).toLowerCase() === ESCROW_STATUS.Refunded,
                markable: true,
              },
            ]}
          />

          <div className="divide-y divide-border/60 text-sm">
            <DetailRow label={t('payments.invoices.escrow.feeSplit')} value={feeLabel} />
            <DetailRow
              label={t('payments.invoices.escrow.beneficiary')}
              value={
                order.beneficiaryAddress ? (
                  <span className="font-mono text-xs break-all">
                    {OmitMiddleString(String(order.beneficiaryAddress), 14)}
                  </span>
                ) : (
                  <span className="text-amber-700 dark:text-amber-400">
                    {t('payments.invoices.escrow.beneficiaryNotSet')}
                  </span>
                )
              }
            />
            {order.heldAt ? (
              <DetailRow
                label={t('payments.invoices.escrow.heldAt')}
                value={new Date(order.heldAt).toLocaleString()}
              />
            ) : null}
            {order.releaseId ? (
              <DetailRow
                label={t('payments.invoices.escrow.releaseId')}
                value={<span className="font-mono text-xs">{order.releaseId}</span>}
              />
            ) : null}
            {order.platformCryptoAmount != null ? (
              <DetailRow
                label={t('payments.invoices.escrow.platformShare')}
                value={
                  <span className="font-mono text-xs">
                    {order.platformCryptoAmount} {order.crypto}
                  </span>
                }
              />
            ) : null}
            {order.beneficiaryCryptoAmount != null ? (
              <DetailRow
                label={t('payments.invoices.escrow.beneficiaryShare')}
                value={
                  <span className="font-mono text-xs">
                    {order.beneficiaryCryptoAmount} {order.crypto}
                  </span>
                }
              />
            ) : null}
            {order.refundedCryptoAmount != null && Number(order.refundedCryptoAmount) > 0 ? (
              <DetailRow
                label={t('payments.invoices.escrow.refunded')}
                value={
                  <span className="font-mono text-xs">
                    {order.refundedCryptoAmount} {order.crypto}
                  </span>
                }
              />
            ) : null}
            {(order.platformPayoutId || order.beneficiaryPayoutId || order.refundPayoutId) && (
              <DetailRow
                label={t('payments.invoices.escrow.payouts')}
                value={
                  <div className="flex flex-wrap justify-end gap-2 text-xs">
                    {order.platformPayoutId ? (
                      <Link
                        href="/payments/payouts"
                        className="text-primary hover:underline"
                      >
                        {t('payments.invoices.escrow.platformPayout', {
                          id: order.platformPayoutId,
                        })}
                      </Link>
                    ) : null}
                    {order.beneficiaryPayoutId ? (
                      <Link
                        href="/payments/payouts"
                        className="text-primary hover:underline"
                      >
                        {t('payments.invoices.escrow.beneficiaryPayout', {
                          id: order.beneficiaryPayoutId,
                        })}
                      </Link>
                    ) : null}
                    {order.refundPayoutId ? (
                      <Link href="/payments/payouts" className="text-primary hover:underline">
                        {t('payments.invoices.escrow.refundPayout', { id: order.refundPayoutId })}
                      </Link>
                    ) : null}
                  </div>
                }
              />
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {canAct ? (
              <>
                <Button onClick={openRelease} className="gap-1.5" disabled={submitting}>
                  <Unlock className="h-4 w-4" />
                  {t('payments.invoices.escrow.releaseEscrow')}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => openRefund()}
                  className="gap-1.5"
                  disabled={submitting}
                >
                  <Undo2 className="h-4 w-4" />
                  {t('payments.invoices.escrow.refund')}
                </Button>
              </>
            ) : null}
            {canPostReleaseRefund ? (
              <Button
                variant="outline"
                onClick={() => openRefund({ postRelease: true })}
                className="gap-1.5"
                disabled={submitting}
              >
                <Undo2 className="h-4 w-4" />
                {t('payments.invoices.escrow.postReleaseRefund')}
              </Button>
            ) : null}
            {depositMode === DEPOSIT_MODE.Create2 ? (
              <>
                <Button
                  variant="secondary"
                  onClick={onBroadcastSweep}
                  className="gap-1.5"
                  disabled={submitting}
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Wand2 className="h-4 w-4" />
                  )}
                  {needsCreate2Factory(order.chainId)
                    ? t('payments.invoices.escrow.broadcastCreate2')
                    : t('payments.invoices.escrow.broadcastSweep')}
                </Button>
                {needsCreate2Factory(order.chainId) ? (
                <Button
                  variant="outline"
                  onClick={onProposeMultisigSweep}
                  className="gap-1.5"
                  disabled={submitting}
                >
                  <FileSignature className="h-4 w-4" />
                  {t('payments.invoices.escrow.proposeMultisig')}
                </Button>
                ) : null}
              </>
            ) : null}
            <Button variant="ghost" asChild className="text-muted-foreground">
              <Link href="/settings?tab=escrow">{t('payments.invoices.escrow.escrowSettings')}</Link>
            </Button>
          </div>

          <EscrowDecisionList
            storeId={Number(order.storeId || storeId)}
            orderId={order.orderId}
            refreshKey={`${status}:${order.refundedCryptoAmount ?? ''}:${decisionVersion}`}
            expectDecisions={
              status === ESCROW_STATUS.Released ||
              status === ESCROW_STATUS.Refunded ||
              Number(order.refundedCryptoAmount) > 0
            }
          />

          {depositMode === DEPOSIT_MODE.Create2 &&
          sweepProposals.some(
            (row) =>
              row.proposalStatus === PAYOUT_PROPOSAL_STATUS.PendingSignatures ||
              row.proposalStatus === PAYOUT_PROPOSAL_STATUS.Ready ||
              row.proposalStatus === PAYOUT_PROPOSAL_STATUS.Failed
          ) ? (
            <div className="rounded-md border p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{t('payments.invoices.escrow.multisigTitle')}</p>
                  <p className="text-xs text-muted-foreground">
                    {t('payments.invoices.escrow.multisigDesc')}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={submitting}
                  onClick={() => void loadSweepProposals()}
                >
                  {t('common.refresh')}
                </Button>
              </div>
              {sweepProposals
                .filter(
                  (row) =>
                    row.proposalStatus === PAYOUT_PROPOSAL_STATUS.PendingSignatures ||
                    row.proposalStatus === PAYOUT_PROPOSAL_STATUS.Ready ||
                    row.proposalStatus === PAYOUT_PROPOSAL_STATUS.Failed
                )
                .map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-col gap-2 border-t pt-2 first:border-t-0 first:pt-0 sm:flex-row sm:items-end sm:justify-between"
                  >
                    <div className="text-xs space-y-1">
                      <div>
                        #{row.id} · {row.step} · {row.proposalStatus} ·{' '}
                        {row.signatureCount}/{row.threshold}
                      </div>
                      {row.lastError ? (
                        <div className="text-destructive break-all">{row.lastError}</div>
                      ) : null}
                      <Input
                        placeholder={t('payments.invoices.escrow.signerPlaceholder')}
                        className="font-mono text-xs h-8 max-w-sm"
                        value={signerByProposal[row.id] || ''}
                        onChange={(e) =>
                          setSignerByProposal((prev) => ({
                            ...prev,
                            [row.id]: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={submitting}
                        onClick={() => void onSignSweepProposal(row)}
                      >
                        {t('payments.invoices.escrow.sign')}
                      </Button>
                      <Button
                        size="sm"
                        disabled={
                          submitting ||
                          row.proposalStatus === PAYOUT_PROPOSAL_STATUS.PendingSignatures
                        }
                        onClick={() => void onBroadcastSweepProposal(row)}
                      >
                        {t('payments.invoices.escrow.broadcast')}
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Dialog
        open={releaseOpen}
        onOpenChange={(open) => {
          if (!submitting) setReleaseOpen(open)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('payments.invoices.escrow.releaseDialogTitle')}</DialogTitle>
            <DialogDescription>
              {t('payments.invoices.escrow.releaseDialogDesc', {
                amount: order.cryptoAmount,
                crypto: order.crypto,
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-2">
              <Label htmlFor="release-id">{t('payments.invoices.escrow.releaseId')}</Label>
              <Input
                id="release-id"
                value={releaseId}
                onChange={(e) => setReleaseId(e.target.value)}
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">
                {t('payments.invoices.escrow.releaseIdHint')}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="beneficiary">
                {t('payments.invoices.escrow.beneficiaryRequired')}{' '}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="beneficiary"
                value={beneficiaryAddress}
                onChange={(e) => setBeneficiaryAddress(e.target.value)}
                placeholder={t('payments.invoices.escrow.beneficiaryPlaceholder')}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="release-reason">
                {t('escrowReceipt.reason')} <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="release-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={ESCROW_REASON_MAX_LENGTH}
                placeholder={t('escrowReceipt.releaseReasonPlaceholder')}
                className="max-h-40"
              />
              <p className="text-xs text-muted-foreground">{t('escrowReceipt.reasonHint')}</p>
            </div>
            <div className="flex items-start gap-2">
              <Checkbox
                id="create-payouts"
                checked={createPayouts}
                onCheckedChange={(v) => setCreatePayouts(!!v)}
              />
              <div className="space-y-0.5">
                <Label htmlFor="create-payouts" className="cursor-pointer">
                  {t('payments.invoices.escrow.createPayouts')}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {t('payments.invoices.escrow.createPayoutsHint')}
                </p>
              </div>
            </div>
            {depositMode === DEPOSIT_MODE.Create2 ? (
              <div className="flex items-start gap-2">
                <Checkbox
                  id="queue-sweep"
                  checked={queueSweep}
                  onCheckedChange={(v) => setQueueSweep(!!v)}
                />
                <div className="space-y-0.5">
                  <Label htmlFor="queue-sweep" className="cursor-pointer">
                    {t('payments.invoices.escrow.queueSweep')}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {needsCreate2Factory(order.chainId)
                      ? t('payments.invoices.escrow.queueSweepHint')
                      : t('payments.invoices.escrow.queueSweepHintGeneric')}
                  </p>
                </div>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={submitting} onClick={() => setReleaseOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button disabled={submitting} onClick={onRelease}>
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {t('payments.invoices.escrow.confirmRelease')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={refundOpen}
        onOpenChange={(open) => {
          if (!submitting) setRefundOpen(open)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {postReleaseRefund
                ? t('payments.invoices.escrow.refundDialogTitlePost')
                : t('payments.invoices.escrow.refundDialogTitle')}
            </DialogTitle>
            <DialogDescription>
              {postReleaseRefund
                ? t('payments.invoices.escrow.refundDescPost')
                : t('payments.invoices.escrow.refundDescHeld')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-2">
              <Label htmlFor="refund-id">{t('payments.invoices.escrow.refundId')}</Label>
              <Input
                id="refund-id"
                value={refundId}
                onChange={(e) => setRefundId(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="refund-amount">{t('payments.invoices.escrow.refundAmountOptional')}</Label>
              <NumericInput
                id="refund-amount"
                value={refundAmount}
                onValueChange={setRefundAmount}
                maxDecimals={Number(order.cryptoDecimals) || 8}
                placeholder={t('payments.invoices.escrow.refundAmountPlaceholder', {
                  amount: order.cryptoAmount,
                  crypto: order.crypto,
                })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="refund-address">{t('payments.invoices.escrow.refundAddressOptional')}</Label>
              <Input
                id="refund-address"
                value={refundAddress}
                onChange={(e) => setRefundAddress(e.target.value)}
                placeholder={t('payments.invoices.escrow.refundAddressPlaceholder')}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="refund-reason">
                {t('escrowReceipt.reason')} <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="refund-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={ESCROW_REASON_MAX_LENGTH}
                placeholder={t('escrowReceipt.refundReasonPlaceholder')}
                className="max-h-40"
              />
              <p className="text-xs text-muted-foreground">{t('escrowReceipt.reasonHint')}</p>
            </div>
            <div className="flex items-start gap-2">
              <Checkbox
                id="create-refund-payout"
                checked={postReleaseRefund ? true : createRefundPayout}
                disabled={postReleaseRefund}
                onCheckedChange={(v) => setCreateRefundPayout(!!v)}
              />
              <div className="space-y-0.5">
                <Label htmlFor="create-refund-payout" className="cursor-pointer">
                  {t('payments.invoices.escrow.createRefundPayout')}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {postReleaseRefund
                    ? t('payments.invoices.escrow.createRefundPayoutHintPost')
                    : t('payments.invoices.escrow.createRefundPayoutHintHeld')}
                </p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={submitting} onClick={() => setRefundOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              disabled={submitting}
              variant="destructive"
              onClick={onRefund}
            >
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {t('payments.invoices.escrow.confirmRefund')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
