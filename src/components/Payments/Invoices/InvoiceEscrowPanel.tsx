import { useCallback, useEffect, useMemo, useState } from 'react'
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

function escrowBadge(status?: string | null) {
  const s = String(status || ESCROW_STATUS.None).toLowerCase()
  if (s === ESCROW_STATUS.Held) {
    return (
      <Badge className="bg-amber-500/10 text-amber-700 border-amber-200 hover:bg-amber-500/20">
        Held
      </Badge>
    )
  }
  if (s === ESCROW_STATUS.Released) {
    return (
      <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-200 hover:bg-emerald-500/20">
        Released
      </Badge>
    )
  }
  if (s === ESCROW_STATUS.Refunded) {
    return <Badge variant="destructive">Refunded</Badge>
  }
  return <Badge variant="secondary">None</Badge>
}

const DetailRow = ({ label, value }: { label: React.ReactNode; value: React.ReactNode }) => (
  <div className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
    <span className="text-muted-foreground text-xs sm:text-sm font-medium shrink-0">{label}</span>
    <div className="text-foreground text-sm text-left sm:text-right font-normal">{value || '—'}</div>
  </div>
)

export default function InvoiceEscrowPanel({ order, onUpdated }: Props) {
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
    setBeneficiaryAddress(String(order.beneficiaryAddress || '').trim())
    setCreatePayouts(true)
    setQueueSweep(depositMode === DEPOSIT_MODE.Create2)
    setReleaseOpen(true)
  }

  const openRefund = (opts?: { postRelease?: boolean }) => {
    setPostReleaseRefund(!!opts?.postRelease)
    setRefundId(newOpId(opts?.postRelease ? 'prref' : 'ref'))
    setRefundAmount('')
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
            ? 'CREATE2 sweep already completed.'
            : `Multisig ${response.data?.step || 'sweep'} proposal #${response.data?.proposalId} ready for signatures`
        )
        setSnackOpen(true)
        await loadSweepProposals()
        await onUpdated()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Propose failed.')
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
      setSnackMessage('Enter a signer address that exists in your wallets')
      setSnackOpen(true)
      return
    }
    try {
      setSubmitting(true)
      const accountPassword = await promptAccountPassword(
        'Account password required to sign CREATE2 multisig sweep'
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
        setSnackMessage(response.message || 'Sign failed')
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
      const response: any = await axios.post(Http.broadcast_multisig_deposit_sweep, {
        store_id: order.storeId || storeId,
        proposal_id: row.id,
      })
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
        setSnackMessage(response.message || 'Broadcast failed')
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
      const preview: any = await axios.get(Http.preview_create2_deploy, {
        params: {
          store_id: order.storeId || storeId,
          user_id: userId,
          network: networkId,
        },
      })
      const walletId = Number(preview?.data?.walletId || 0)
      if (!preview?.result || !walletId) {
        setSnackSeverity('error')
        setSnackMessage(preview?.message || 'Could not resolve store Tron treasury wallet')
        setSnackOpen(true)
        return
      }

      const accountPassword = await promptAccountPassword(
        'Account password required to broadcast CREATE2 deployDeposit / sweepToken'
      )
      if (accountPassword === null) return

      const walletPassword = await promptWalletPasswordIfNeeded(walletId)
      if (walletPassword === null) return

      const response: any = await axios.post(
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
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(
          response.data?.skippedEmpty
            ? 'Deposit deployed; token balance was empty.'
            : `CREATE2 sweep completed${
                response.data?.sweepTxId ? ` (${response.data.sweepTxId})` : ''
              }`
        )
        setSnackOpen(true)
        await onUpdated()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Sweep broadcast failed.')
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
      setSnackMessage('Beneficiary address is required to release escrow.')
      setSnackOpen(true)
      return
    }
    if (!releaseId.trim()) {
      setSnackSeverity('error')
      setSnackMessage('Release ID is required.')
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
        beneficiary_address: beneficiary,
        create_payouts: createPayouts ? 1 : 2,
        queue_sweep: queueSweep ? 1 : 2,
      })
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(
          response.data?.idempotent
            ? 'Release already recorded (idempotent).'
            : 'Escrow released — payouts queued when enabled.'
        )
        setSnackOpen(true)
        setReleaseOpen(false)
        await onUpdated()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Release failed.')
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
      setSnackMessage('Refund ID is required.')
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
            ? 'Refund already recorded (idempotent).'
            : response.data?.phase === 'post_release'
              ? response.data?.full
                ? 'Post-release refund recorded (full). Unpaid split payouts cancelled when pending.'
                : 'Post-release refund recorded — send the EscrowRefund payout from treasury.'
              : response.data?.full
                ? 'Escrow fully refunded.'
                : 'Partial escrow refund recorded.'
        )
        setSnackOpen(true)
        setRefundOpen(false)
        await onUpdated()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Refund failed.')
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
                Escrow
              </CardTitle>
              <CardDescription>
                Settled funds stay held until you release the split or refund the payer.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {escrowBadge(status)}
              <Badge variant="outline" className="font-normal">
                {depositMode === DEPOSIT_MODE.Create2 ? 'CREATE2' : 'Fixed'}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <GuideChecklist
            guideId={`invoice-escrow-${order.orderId}`}
            storeId={storeId}
            compact
            title="Escrow actions on this invoice"
            description="Follow the path that matches deposit mode and treasury type."
            steps={[
              {
                id: 'held',
                title: 'Wait until status is Held (after settlement)',
                description: 'Fixed deposits settle to the store address; CREATE2 may still need deploy/sweep.',
                done: String(status).toLowerCase() === ESCROW_STATUS.Held ||
                  String(status).toLowerCase() === ESCROW_STATUS.Released ||
                  String(status).toLowerCase() === ESCROW_STATUS.Refunded,
                markable: true,
              },
              {
                id: 'sweep',
                title: 'CREATE2: Broadcast sweep or Propose multisig sweep',
                description: 'EOA treasury uses Broadcast; multisig treasury uses Propose → Sign → Broadcast.',
                done: depositMode !== DEPOSIT_MODE.Create2,
                markable: true,
              },
              {
                id: 'release',
                title: 'Release with a unique release_id (or refund while held)',
                description: 'Release creates platform/beneficiary payouts; refunds can be full or partial.',
                done:
                  String(status).toLowerCase() === ESCROW_STATUS.Released ||
                  String(status).toLowerCase() === ESCROW_STATUS.Refunded,
                markable: true,
              },
            ]}
          />

          <div className="divide-y divide-border/60 text-sm">
            <DetailRow label="Fee split" value={feeLabel} />
            <DetailRow
              label="Beneficiary"
              value={
                order.beneficiaryAddress ? (
                  <span className="font-mono text-xs break-all">
                    {OmitMiddleString(String(order.beneficiaryAddress), 14)}
                  </span>
                ) : (
                  <span className="text-amber-700 dark:text-amber-400">Not set — required on release</span>
                )
              }
            />
            {order.heldAt ? (
              <DetailRow label="Held at" value={new Date(order.heldAt).toLocaleString()} />
            ) : null}
            {order.releaseId ? (
              <DetailRow
                label="Release ID"
                value={<span className="font-mono text-xs">{order.releaseId}</span>}
              />
            ) : null}
            {order.platformCryptoAmount != null ? (
              <DetailRow
                label="Platform share"
                value={
                  <span className="font-mono text-xs">
                    {order.platformCryptoAmount} {order.crypto}
                  </span>
                }
              />
            ) : null}
            {order.beneficiaryCryptoAmount != null ? (
              <DetailRow
                label="Beneficiary share"
                value={
                  <span className="font-mono text-xs">
                    {order.beneficiaryCryptoAmount} {order.crypto}
                  </span>
                }
              />
            ) : null}
            {order.refundedCryptoAmount != null && Number(order.refundedCryptoAmount) > 0 ? (
              <DetailRow
                label="Refunded"
                value={
                  <span className="font-mono text-xs">
                    {order.refundedCryptoAmount} {order.crypto}
                  </span>
                }
              />
            ) : null}
            {(order.platformPayoutId || order.beneficiaryPayoutId || order.refundPayoutId) && (
              <DetailRow
                label="Payouts"
                value={
                  <div className="flex flex-wrap justify-end gap-2 text-xs">
                    {order.platformPayoutId ? (
                      <Link
                        href="/payments/payouts"
                        className="text-primary hover:underline"
                      >
                        Platform #{order.platformPayoutId}
                      </Link>
                    ) : null}
                    {order.beneficiaryPayoutId ? (
                      <Link
                        href="/payments/payouts"
                        className="text-primary hover:underline"
                      >
                        Beneficiary #{order.beneficiaryPayoutId}
                      </Link>
                    ) : null}
                    {order.refundPayoutId ? (
                      <Link href="/payments/payouts" className="text-primary hover:underline">
                        Refund #{order.refundPayoutId}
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
                  Release escrow
                </Button>
                <Button
                  variant="outline"
                  onClick={() => openRefund()}
                  className="gap-1.5"
                  disabled={submitting}
                >
                  <Undo2 className="h-4 w-4" />
                  Refund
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
                Post-release refund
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
                  Broadcast CREATE2 sweep
                </Button>
                <Button
                  variant="outline"
                  onClick={onProposeMultisigSweep}
                  className="gap-1.5"
                  disabled={submitting}
                >
                  <FileSignature className="h-4 w-4" />
                  Propose multisig sweep
                </Button>
              </>
            ) : null}
            <Button variant="ghost" asChild className="text-muted-foreground">
              <Link href="/settings?tab=escrow">Escrow settings</Link>
            </Button>
          </div>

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
                  <p className="text-sm font-medium">CREATE2 multisig proposals</p>
                  <p className="text-xs text-muted-foreground">
                    Sign with treasury Account Permission keys, then broadcast. Deploy first, then
                    propose sweep.
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={submitting}
                  onClick={() => void loadSweepProposals()}
                >
                  Refresh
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
                        placeholder="Signer address"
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
                        Sign
                      </Button>
                      <Button
                        size="sm"
                        disabled={
                          submitting ||
                          row.proposalStatus === PAYOUT_PROPOSAL_STATUS.PendingSignatures
                        }
                        onClick={() => void onBroadcastSweepProposal(row)}
                      >
                        Broadcast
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
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Release escrow</DialogTitle>
            <DialogDescription>
              Split {order.cryptoAmount} {order.crypto} by the platform fee and create awaiting
              payouts when enabled.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-2">
              <Label htmlFor="release-id">Release ID</Label>
              <Input
                id="release-id"
                value={releaseId}
                onChange={(e) => setReleaseId(e.target.value)}
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">Idempotent key — reuse to safely retry.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="beneficiary">
                Beneficiary address <span className="text-destructive">*</span>
              </Label>
              <Input
                id="beneficiary"
                value={beneficiaryAddress}
                onChange={(e) => setBeneficiaryAddress(e.target.value)}
                placeholder="School / merchant receive address"
                className="font-mono text-xs"
              />
            </div>
            <div className="flex items-start gap-2">
              <Checkbox
                id="create-payouts"
                checked={createPayouts}
                onCheckedChange={(v) => setCreatePayouts(!!v)}
              />
              <div className="space-y-0.5">
                <Label htmlFor="create-payouts" className="cursor-pointer">
                  Create platform & beneficiary payouts
                </Label>
                <p className="text-xs text-muted-foreground">
                  Payouts appear under Payments → Payouts as Awaiting Payment.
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
                    Queue CREATE2 deposit sweep
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Queues a sweep job. Use “Broadcast CREATE2 sweep” (or auto_sweep cron) to
                    deployDeposit + sweepToken on-chain.
                  </p>
                </div>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={submitting} onClick={() => setReleaseOpen(false)}>
              Cancel
            </Button>
            <Button disabled={submitting} onClick={onRelease}>
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Confirm release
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
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {postReleaseRefund ? 'Post-release refund' : 'Refund escrow'}
            </DialogTitle>
            <DialogDescription>
              {postReleaseRefund
                ? 'Creates an EscrowRefund payout from treasury to the buyer. Escrow stays Released; unpaid platform/beneficiary payouts are cancelled on a full clawback.'
                : 'Refund from Held before release. Leave amount empty for the full remaining balance.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-2">
              <Label htmlFor="refund-id">Refund ID</Label>
              <Input
                id="refund-id"
                value={refundId}
                onChange={(e) => setRefundId(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="refund-amount">Crypto amount (optional)</Label>
              <NumericInput
                id="refund-amount"
                value={refundAmount}
                onValueChange={setRefundAmount}
                maxDecimals={Number(order.cryptoDecimals) || 8}
                placeholder={`Full remaining (${order.cryptoAmount} ${order.crypto})`}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="refund-address">Refund address (optional)</Label>
              <Input
                id="refund-address"
                value={refundAddress}
                onChange={(e) => setRefundAddress(e.target.value)}
                placeholder="Defaults to payer when creating a payout"
                className="font-mono text-xs"
              />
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
                  Create refund payout
                </Label>
                <p className="text-xs text-muted-foreground">
                  {postReleaseRefund
                    ? 'Required for post-release — treasury must send EscrowRefund to the buyer.'
                    : 'Off by default — turn on to queue an Awaiting Payment refund send.'}
                </p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={submitting} onClick={() => setRefundOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={submitting}
              variant="destructive"
              onClick={onRefund}
            >
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Confirm refund
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
