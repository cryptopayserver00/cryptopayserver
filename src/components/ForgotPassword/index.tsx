import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouter } from 'next/router'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'

import { AuthShell } from '@/components/Auth/AuthShell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSnackPresistStore } from '@/lib/store'
import { useRedirectIfAuthenticated } from '@/hooks/useRedirectIfAuthenticated'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { IsValidEmail, isValidPassword } from '@/utils/verify'
import { useShallow } from 'zustand/react/shallow'

const ForgotPassword = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const [email, setEmail] = useState<string>('')
  const [password, setPassword] = useState<string>('')
  const [confirmPassword, setConfirmPassword] = useState<string>('')
  const [token, setToken] = useState<string>('')
  const [loading, setLoading] = useState(false)

  useRedirectIfAuthenticated()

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
    // Prefer fragment token (not logged / not in Referer); fall back to legacy query param.
    let fromHash = ''
    if (typeof window !== 'undefined' && window.location.hash) {
      const params = new URLSearchParams(window.location.hash.replace(/^#/, ''))
      fromHash = params.get('token') || ''
    }
    const q = router.query.token
    const fromQuery = typeof q === 'string' ? q : ''
    const next = fromHash || fromQuery
    if (next) {
      setToken(next)
      // Drop query token from the address bar after capture.
      if (fromQuery && !fromHash) {
        router.replace('/forgot-password', undefined, { shallow: true })
      }
    }
  }, [router.isReady, router.query.token, router])

  const onSendResetEmail = async () => {
    if (!email || !IsValidEmail(email)) {
      showSnack('error', t('auth.invalidEmail'))
      return
    }

    try {
      setLoading(true)
      const response: any = await axios.post(Http.send_reset_email, { email })

      if (response.result) {
        showSnack('success', t('auth.resetSent'))
      } else {
        showSnack('error', t('auth.unableSendReset'))
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const onSetNewPassword = async () => {
    if (!token) {
      showSnack('error', t('auth.missingResetToken'))
      return
    }
    if (!password || !isValidPassword(password)) {
      showSnack('error', t('auth.invalidPassword'))
      return
    }
    if (password !== confirmPassword) {
      showSnack('error', t('auth.passwordsDoNotMatch'))
      return
    }

    try {
      setLoading(true)
      const response: any = await axios.post(Http.reset_password, {
        token,
        password,
      })

      if (response.result) {
        showSnack('success', t('auth.passwordUpdated'))
        setTimeout(() => {
          window.location.href = '/login'
        }, 800)
      } else {
        showSnack('error', response.message || t('auth.unableResetPassword'))
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title={token ? t('auth.setNewPasswordTitle') : t('auth.forgotTitle')}
      subtitle={token ? t('auth.setNewPasswordSubtitle') : t('auth.forgotSubtitleEmail')}
    >
      {!token ? (
        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="email">{t('auth.email')}</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSendResetEmail()
              }}
              placeholder="you@example.com"
              className="h-11 border-slate-200 bg-white"
            />
          </div>

          <Button
            className="h-11 w-full bg-teal-800 text-white hover:bg-teal-700"
            size="lg"
            onClick={onSendResetEmail}
            disabled={loading}
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('auth.sendReset')}
          </Button>

          <p className="text-center text-sm text-slate-500">
            {t('auth.rememberedPassword')}{' '}
            <Link href="/login" className="font-medium text-teal-800 hover:text-teal-700">
              {t('auth.backToSignIn')}
            </Link>
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="password">{t('auth.newPassword')}</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 border-slate-200 bg-white"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm">{t('auth.confirmPassword')}</Label>
            <Input
              id="confirm"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSetNewPassword()
              }}
              className="h-11 border-slate-200 bg-white"
            />
          </div>

          <Button
            className="h-11 w-full bg-teal-800 text-white hover:bg-teal-700"
            size="lg"
            onClick={onSetNewPassword}
            disabled={loading}
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('auth.updatePassword')}
          </Button>

          <p className="text-center text-sm text-slate-500">
            <Link href="/login" className="font-medium text-teal-800 hover:text-teal-700">
              {t('auth.backToSignIn')}
            </Link>
          </p>
        </div>
      )}
    </AuthShell>
  )
}

export default ForgotPassword
