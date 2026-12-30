import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import { Copy, Download, ExternalLink, FileCheck2 } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  copyText,
  decisionTypeLabel,
  downloadReceipt,
  formatReceiptTime,
} from '@/components/Receipts/shared'
import { useSnackPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { Http } from '@/utils/http/http'
import type { EscrowReceiptEnvelope } from '@/utils/escrow-receipt'

type Decision = {
  id: number
  type: string
  operationId: string
  phase: string
  actorType: string
  actorUserId: number | null
  actorApiKeyId: number | null
  actorLabel: string | null
  actorRole: string | null
  reason: string | null
  decidedAt: string
  receiptId: string
  receiptPath: string
  receipt: EscrowReceiptEnvelope
}

type Props = {
  storeId: number
  orderId: number | string
  /** Changes whenever a new decision may exist. */
  refreshKey: string
  expectDecisions: boolean
}

export default function EscrowDecisionList({
  storeId,
  orderId,
  refreshKey,
  expectDecisions,
}: Props) {
  const { t } = useTranslation()
  const [decisions, setDecisions] = useState<Decision[] | null>(null)
  const [sharedOnCheckout, setSharedOnCheckout] = useState(false)
  const [failed, setFailed] = useState(false)
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  useEffect(() => {
    if (!storeId || !orderId) return
    let cancelled = false
    axios
      .get(Http.find_escrow_decisions, { params: { store_id: storeId, order_id: orderId } })
      .then((response: any) => {
        if (cancelled) return
        if (response.result && response.data) {
          setDecisions(response.data.decisions || [])
          setSharedOnCheckout(Boolean(response.data.sharedOnCheckout))
          setFailed(false)
        } else {
          setFailed(true)
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [storeId, orderId, refreshKey])

  const onCopy = async (path: string) => {
    const ok = await copyText(`${window.location.origin}${path}`)
    setSnackSeverity(ok ? 'success' : 'error')
    setSnackMessage(ok ? t('escrowReceipt.linkCopied') : t('common.copyFailed'))
    setSnackOpen(true)
  }

  const actorText = (d: Decision) => {
    if (d.actorType === 'api_key') {
      const name = d.actorLabel ? `${d.actorLabel} (#${d.actorApiKeyId})` : `#${d.actorApiKeyId}`
      return t('escrowReceipt.actorApiKey', { name })
    }
    const who = d.actorLabel || `#${d.actorUserId}`
    return d.actorRole ? `${who} (${d.actorRole})` : who
  }

  if (failed) {
    return expectDecisions ? (
      <p className="text-xs text-destructive">{t('escrowReceipt.listFailed')}</p>
    ) : null
  }
  if (!decisions) return null
  if (decisions.length === 0 && !expectDecisions) return null

  return (
    <div className="space-y-3 rounded-md border p-3" data-testid="escrow-decisions">
      <div>
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <FileCheck2 className="h-4 w-4 text-muted-foreground" />
          {t('escrowReceipt.listTitle')}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {decisions.length === 0
            ? t('escrowReceipt.listEmpty')
            : sharedOnCheckout
              ? t('escrowReceipt.listSharedOnCheckout')
              : t('escrowReceipt.listSharedByLink')}
        </p>
      </div>
      {decisions.map((d) => (
        <div key={d.id} className="space-y-2 border-t pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Badge variant="outline">{decisionTypeLabel(t, d.type, d.phase)}</Badge>
              <span className="break-all font-mono text-xs text-muted-foreground">
                {d.operationId}
              </span>
            </div>
            <span className="text-xs text-muted-foreground">{formatReceiptTime(d.decidedAt)}</span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">{t('escrowReceipt.decidedBy')}</dt>
            <dd className="break-all">{actorText(d)}</dd>
            <dt className="text-muted-foreground">{t('escrowReceipt.reason')}</dt>
            <dd className="whitespace-pre-wrap break-words">
              {d.reason || (
                <span className="text-muted-foreground">{t('escrowReceipt.noReason')}</span>
              )}
            </dd>
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link href={d.receiptPath} target="_blank" rel="noreferrer">
                <ExternalLink className="h-3.5 w-3.5" />
                {t('escrowReceipt.view')}
              </Link>
            </Button>
            <Button size="sm" variant="outline" onClick={() => void onCopy(d.receiptPath)}>
              <Copy className="h-3.5 w-3.5" />
              {t('escrowReceipt.copyLink')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => downloadReceipt(d.receipt, d.receiptId)}
            >
              <Download className="h-3.5 w-3.5" />
              {t('escrowReceipt.download')}
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}
