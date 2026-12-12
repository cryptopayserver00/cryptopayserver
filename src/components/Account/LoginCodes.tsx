import { useCallback, useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Copy, Loader2, QrCode, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SectionHeader } from '@/components/Common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useSnackPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'

type CodeStatus = 'idle' | 'pending' | 'used' | 'expired'

const LoginCodes = () => {
  const { t } = useTranslation()
  const [displayCode, setDisplayCode] = useState('')
  const [qrValue, setQrValue] = useState('')
  const [remainingSec, setRemainingSec] = useState(0)
  const [status, setStatus] = useState<CodeStatus>('idle')
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const showSnack = useCallback(
    (severity: 'success' | 'error', message: string) => {
      setSnackSeverity(severity)
      setSnackMessage(message)
      setSnackOpen(true)
    },
    [setSnackSeverity, setSnackMessage, setSnackOpen]
  )

  const clearTimers = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
    if (tickRef.current) {
      clearInterval(tickRef.current)
      tickRef.current = null
    }
  }, [])

  const resetCode = useCallback(() => {
    clearTimers()
    setDisplayCode('')
    setQrValue('')
    setRemainingSec(0)
    setStatus('idle')
  }, [clearTimers])

  const startPolling = useCallback(
    (code: string) => {
      if (pollRef.current) clearInterval(pollRef.current)
      pollRef.current = setInterval(async () => {
        try {
          const response: any = await axios.get(Http.login_code_status, {
            params: { code },
          })
          if (!response.result) return
          const next = response.data?.status as CodeStatus
          if (next === 'used') {
            setStatus('used')
            clearTimers()
            showSnack('success', t('account.loginCodes.usedSnack'))
          } else if (next === 'expired') {
            setStatus('expired')
            clearTimers()
          }
        } catch {
          // Ignore transient poll errors
        }
      }, 2000)
    },
    [clearTimers, showSnack, t]
  )

  const startCountdown = useCallback(
    (until: number) => {
      if (tickRef.current) clearInterval(tickRef.current)
      const tick = () => {
        const left = Math.max(0, Math.ceil((until - Date.now()) / 1000))
        setRemainingSec(left)
        if (left <= 0) {
          setStatus((prev) => (prev === 'used' ? prev : 'expired'))
          clearTimers()
        }
      }
      tick()
      tickRef.current = setInterval(tick, 250)
    },
    [clearTimers]
  )

  const generateCode = async () => {
    try {
      setLoading(true)
      const response: any = await axios.post(Http.create_login_code, {})
      if (!response.result || !response.data?.rawCode) {
        showSnack('error', response.message || t('account.loginCodes.createFailed'))
        return
      }

      const code: string = response.data.rawCode
      const formatted: string = response.data.code || code
      const until: number = Number(response.data.expiresAt) || Date.now() + 120_000
      const origin = typeof window !== 'undefined' ? window.location.origin : ''
      const loginUrl = `${origin}/login?code=${encodeURIComponent(formatted)}`

      clearTimers()
      setDisplayCode(formatted)
      setQrValue(loginUrl)
      setStatus('pending')
      startCountdown(until)
      startPolling(code)
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void generateCode()
    return () => clearTimers()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onCopy = async () => {
    if (!displayCode) return
    try {
      await navigator.clipboard.writeText(displayCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      showSnack('error', t('account.loginCodes.couldNotCopy'))
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <SectionHeader
        title={t('account.loginCodes.title')}
        description={t('account.loginCodes.description')}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <QrCode className="h-4 w-4" />
            {t('account.loginCodes.scanTitle')}
          </CardTitle>
          <CardDescription>{t('account.loginCodes.scanDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {status === 'idle' && loading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('account.loginCodes.generating')}
            </div>
          ) : null}

          {status === 'pending' || status === 'used' || status === 'expired' ? (
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
              <div className="inline-flex shrink-0 rounded-xl border bg-white p-5 shadow-sm">
                {qrValue ? (
                  <QRCodeSVG value={qrValue} width={220} height={220} />
                ) : (
                  <div className="flex h-[220px] w-[220px] items-center justify-center text-sm text-muted-foreground">
                    {t('account.loginCodes.noCode')}
                  </div>
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {t('account.loginCodes.loginCode')}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <p className="font-mono text-3xl font-semibold tracking-[0.2em] text-foreground">
                      {displayCode || '————'}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={onCopy}
                      disabled={!displayCode || status !== 'pending'}
                      aria-label={t('account.loginCodes.copyCodeAria')}
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                {status === 'pending' ? (
                  <p className="text-sm text-muted-foreground">
                    {t('account.loginCodes.expiresIn')}{' '}
                    <span className="font-medium text-foreground tabular-nums">
                      {remainingSec}s
                    </span>
                  </p>
                ) : null}

                {status === 'used' ? (
                  <p className="text-sm font-medium text-teal-800">
                    {t('account.loginCodes.codeUsed')}
                  </p>
                ) : null}

                {status === 'expired' ? (
                  <p className="text-sm text-muted-foreground">{t('account.loginCodes.codeExpired')}</p>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    onClick={() => void generateCode()}
                    disabled={loading}
                    className="gap-2"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    {status === 'pending'
                      ? t('account.loginCodes.generateNewCode')
                      : t('account.loginCodes.generateCode')}
                  </Button>
                  {status === 'used' || status === 'expired' ? (
                    <Button type="button" variant="ghost" onClick={resetCode}>
                      {t('account.loginCodes.clear')}
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {status === 'idle' && !loading ? (
            <Button type="button" onClick={() => void generateCode()} className="gap-2">
              <RefreshCw className="h-4 w-4" />
              {t('account.loginCodes.generateLoginCode')}
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}

export default LoginCodes
