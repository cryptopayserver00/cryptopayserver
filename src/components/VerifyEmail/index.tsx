import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { Loader2 } from 'lucide-react'

import { AuthShell } from '@/components/Auth/AuthShell'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSnackPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { IsValidEmail } from '@/utils/verify'
import { useShallow } from 'zustand/react/shallow'

type Status = 'idle' | 'verifying' | 'verified' | 'already' | 'error'

const VerifyEmail = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [resending, setResending] = useState(false)
  const [tokenTried, setTokenTried] = useState(false)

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

  useEffect(() => {
    if (!router.isReady) return
    const q = router.query.email
    const fromQuery = typeof q === 'string' ? q : ''
    if (fromQuery) setEmail(fromQuery)
  }, [router.isReady, router.query.email])

  useEffect(() => {
    if (!router.isReady || tokenTried) return

    let fromHash = ''
    if (typeof window !== 'undefined' && window.location.hash) {
      const params = new URLSearchParams(window.location.hash.replace(/^#/, ''))
      fromHash = params.get('token') || ''
    }
    const q = router.query.token
    const fromQuery = typeof q === 'string' ? q : ''
    const token = fromHash || fromQuery
    setTokenTried(true)

    if (!token) return

    if (fromQuery && !fromHash) {
      router.replace('/verify-email', undefined, { shallow: true })
    }

    void (async () => {
      try {
        setStatus('verifying')
        const response: any = await axios.post(Http.verify_email, { token })
        if (response.result) {
          if (response.data?.alreadyVerified) {
            setStatus('already')
          } else {
            setStatus('verified')
          }
          if (response.data?.email) setEmail(String(response.data.email))
        } else {
          setStatus('error')
          setErrorMessage(response.message || t('auth.invalidVerifyLink'))
        }
      } catch (e) {
        setStatus('error')
        setErrorMessage(getApiErrorMessage(e))
        console.error(e)
      }
    })()
  }, [router.isReady, router.query.token, router, tokenTried])

  const onResend = async () => {
    if (!email || !IsValidEmail(email)) {
      showSnack('error', t('auth.invalidEmail'))
      return
    }

    try {
      setResending(true)
      const response: any = await axios.post(Http.send_verify_email, { email })
      if (response.result) {
        if (response.data?.alreadyVerified) {
          setStatus('already')
          showSnack('success', t('auth.emailAlreadyVerified'))
        } else {
          showSnack('success', t('auth.verifySent'))
        }
      } else {
        showSnack('error', response.message || t('auth.unableSendVerify'))
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setResending(false)
    }
  }

  const title =
    status === 'verified' || status === 'already'
      ? t('auth.verifyEmailDone')
      : status === 'verifying'
        ? t('auth.verifyEmailVerifying')
        : t('auth.verifyEmailTitle')

  const subtitle =
    status === 'verified' || status === 'already'
      ? t('auth.verifyEmailDoneBody')
      : status === 'verifying'
        ? t('auth.verifyEmailVerifyingBody')
        : t('auth.verifyEmailSubtitle')

  return (
    <AuthShell title={title} subtitle={subtitle}>
      <div className="space-y-5">
        {(status === 'verified' || status === 'already') && (
          <Alert className="border-teal-200 bg-teal-50">
            <AlertDescription className="text-teal-900">
              {status === 'already'
                ? t('auth.verifyEmailAlready')
                : t('auth.verifyEmailThanks')}
            </AlertDescription>
          </Alert>
        )}

        {status === 'error' && (
          <Alert className="border-red-200 bg-red-50">
            <AlertDescription className="text-red-800">
              {errorMessage || t('auth.verifyErrorFallback')}
            </AlertDescription>
          </Alert>
        )}

        {status === 'verifying' ? (
          <div className="flex items-center justify-center gap-2 py-6 text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin" />
            {t('auth.verifyingEllipsis')}
          </div>
        ) : status === 'verified' || status === 'already' ? (
          <Button
            size="lg"
            className="h-11 w-full bg-teal-800 text-white hover:bg-teal-700"
            asChild
          >
            <Link href="/login">{t('auth.continueSignIn')}</Link>
          </Button>
        ) : (
          <>
            <div className="space-y-2">
              <Label htmlFor="email">{t('auth.email')}</Label>
              <Input
                id="email"
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 border-slate-200 bg-white"
              />
            </div>

            <Button
              size="lg"
              className="h-11 w-full bg-teal-800 text-white hover:bg-teal-700"
              onClick={() => void onResend()}
              disabled={resending}
            >
              {resending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {resending ? t('common.sending') : t('auth.resendVerify')}
            </Button>
          </>
        )}

        <p className="text-center text-sm text-slate-500">
          {t('auth.alreadyVerified')}{' '}
          <Link href="/login" className="font-medium text-teal-800 hover:text-teal-700">
            {t('auth.signIn')}
          </Link>
        </p>
      </div>
    </AuthShell>
  )
}

export default VerifyEmail
