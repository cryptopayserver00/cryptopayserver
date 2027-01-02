import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Loader2, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { useSnackPresistStore, useStorePresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'

type ChatTurn = { role: 'user' | 'assistant'; content: string }

type AccessStatus = {
  available: boolean
  reason: string
  source: string | null
  keyMode: string
  quota: {
    requestLimit: number
    tokenLimit: number
    requestsRemaining: number | null
    tokensRemaining: number | null
  }
}

export default function AssistantPanel({
  orderId,
  compact = false,
}: {
  orderId?: string
  compact?: boolean
}) {
  const { t } = useTranslation()
  const { storeId } = useStorePresistStore(useShallow((state) => ({ storeId: state.storeId })))
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore()
  const [status, setStatus] = useState<AccessStatus | null>(null)
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [asking, setAsking] = useState(false)
  const [loading, setLoading] = useState(false)

  const notify = (severity: 'success' | 'error', message: string) => {
    setSnackSeverity(severity)
    setSnackMessage(message)
    setSnackOpen(true)
  }

  const loadStatus = useCallback(async () => {
    if (!storeId) return
    setLoading(true)
    try {
      const resp: any = await axios.get(Http.ai_status, { params: { store_id: storeId } })
      if (resp?.result) setStatus(resp.data)
      else setStatus(null)
    } catch (e) {
      setStatus(null)
    } finally {
      setLoading(false)
    }
  }, [storeId])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  const diagnose = async () => {
    if (!storeId || asking) return
    setAsking(true)
    const prompt = t('assistant.diagnosePrompt')
    const nextTurns: ChatTurn[] = [...turns, { role: 'user', content: prompt }]
    setTurns(nextTurns)
    try {
      const resp: any = await axios.post(Http.ai_troubleshoot, {
        store_id: storeId,
        question: prompt,
      })
      if (!resp?.result) {
        notify('error', resp?.message || t('assistant.askFailed'))
        setTurns(turns)
        return
      }
      setTurns([...nextTurns, { role: 'assistant', content: String(resp.data?.answer || '') }])
      void loadStatus()
    } catch (e: any) {
      notify('error', getApiErrorMessage(e, t('assistant.askFailed')))
      setTurns(turns)
    } finally {
      setAsking(false)
    }
  }

  const ask = async (preset?: string) => {
    const text = String(preset || question).trim()
    if (!text || !storeId || asking) return
    setAsking(true)
    const nextTurns: ChatTurn[] = [...turns, { role: 'user', content: text }]
    setTurns(nextTurns)
    setQuestion('')
    try {
      const resp: any = await axios.post(Http.ai_ask, {
        store_id: storeId,
        question: text,
        order_id: orderId || undefined,
        history: nextTurns.slice(0, -1).slice(-6),
      })
      if (!resp?.result) {
        notify('error', resp?.message || t('assistant.askFailed'))
        setTurns(turns)
        setQuestion(text)
        return
      }
      setTurns([...nextTurns, { role: 'assistant', content: String(resp.data?.answer || '') }])
      void loadStatus()
    } catch (e: any) {
      notify('error', getApiErrorMessage(e, t('assistant.askFailed')))
      setTurns(turns)
      setQuestion(text)
    } finally {
      setAsking(false)
    }
  }

  const remaining =
    status?.source === 'platform' && status.quota.requestsRemaining != null
      ? t('assistant.remainingRequests', { count: status.quota.requestsRemaining })
      : status?.source === 'byok'
        ? t('assistant.usingByok')
        : null
  const tokenRemaining =
    status?.source === 'platform' && status.quota.tokensRemaining != null
      ? t('assistant.remainingTokens', { count: status.quota.tokensRemaining })
      : null

  return (
    <Card className={compact ? '' : 'border-primary/20'}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <MessageSquare className="h-4 w-4" />
          {t('assistant.title')}
          {status?.available ? (
            <Badge variant="secondary">{t('assistant.ready')}</Badge>
          ) : (
            <Badge variant="outline">{t('assistant.unavailable')}</Badge>
          )}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{t('assistant.readonlyHint')}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading && !status ? (
          <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
        ) : !status?.available ? (
          <p className="text-sm text-muted-foreground">
            {status?.reason || t('assistant.setupHint')}
          </p>
        ) : (
          <>
            {(remaining || tokenRemaining) && (
              <p className="text-xs text-muted-foreground">
                {[remaining, tokenRemaining].filter(Boolean).join(' · ')}
              </p>
            )}
            {status.source === 'platform' && status.quota.requestLimit > 0 && (
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        ((status.quota.requestLimit - (status.quota.requestsRemaining || 0)) /
                          status.quota.requestLimit) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={asking}
                onClick={() =>
                  void ask(
                    orderId
                      ? t('assistant.presetInvoice', { orderId })
                      : t('assistant.presetRecent')
                  )
                }
              >
                {orderId ? t('assistant.explainInvoice') : t('assistant.summarizeRecent')}
              </Button>
              {!compact && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={asking}
                    onClick={() => void ask(t('assistant.presetEscrow'))}
                  >
                    {t('assistant.heldEscrow')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={asking}
                    onClick={() => void ask(t('assistant.presetWebhooks'))}
                  >
                    {t('assistant.failedWebhooks')}
                  </Button>
                  <Button type="button" size="sm" variant="outline" disabled={asking} onClick={() => void diagnose()}>
                    {t('assistant.diagnose')}
                  </Button>
                </>
              )}
            </div>
            <div className="max-h-72 space-y-2 overflow-y-auto rounded-md border bg-muted/20 p-3">
              {turns.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('assistant.empty')}</p>
              ) : (
                turns.map((turn, index) => (
                  <div
                    key={`${turn.role}-${index}`}
                    className={
                      turn.role === 'user'
                        ? 'text-sm font-medium'
                        : 'text-sm text-muted-foreground whitespace-pre-wrap'
                    }
                  >
                    {turn.content}
                  </div>
                ))
              )}
            </div>
            <Textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t('assistant.placeholder')}
              rows={compact ? 3 : 4}
            />
            <Button type="button" onClick={() => void ask()} disabled={asking || !question.trim()}>
              {asking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {t('assistant.ask')}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  )
}
