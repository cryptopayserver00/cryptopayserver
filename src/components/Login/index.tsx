import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { Eye, EyeOff, Loader2 } from 'lucide-react'

import { AuthShell } from '@/components/Auth/AuthShell'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
  useWalletPresistStore,
} from '@/lib/store'
import { useRedirectIfAuthenticated } from '@/hooks/useRedirectIfAuthenticated'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { IsValidEmail, isValidPassword } from '@/utils/verify'
import { syncWalletForStore } from '@/utils/sync-wallet-for-store'
import { pickPreferredStore, rememberLastStore } from '@/utils/last-store'
import { useShallow } from 'zustand/react/shallow'

type LoginMode = 'password' | '2fa' | 'code'

function normalizeLoginCodeInput(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8)
}

function formatLoginCodeInput(raw: string): string {
  const normalized = normalizeLoginCodeInput(raw)
  if (normalized.length <= 4) return normalized
  return `${normalized.slice(0, 4)}-${normalized.slice(4)}`
}

const Login = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const [email, setEmail] = useState<string>('')
  const [password, setPassword] = useState<string>('')
  const [totpCode, setTotpCode] = useState<string>('')
  const [loginCode, setLoginCode] = useState<string>('')
  const [mode, setMode] = useState<LoginMode>('password')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [autoCodeTried, setAutoCodeTried] = useState(false)
  const [needsEmailVerify, setNeedsEmailVerify] = useState(false)
  const [resendingVerify, setResendingVerify] = useState(false)

  // Disable while a login attempt is in flight so finishLogin can set store
  // state without racing a full-page redirect from this hook.
  useRedirectIfAuthenticated('/dashboard', !loading)

  const { setUserId, setUserEmail, setUsername, setIsLogin } = useUserPresistStore(
    useShallow((state) => ({
      setUserId: state.setUserId,
      setUserEmail: state.setUserEmail,
      setUsername: state.setUsername,
      setIsLogin: state.setIsLogin,
    }))
  )

  const { setStoreId, setStoreName, setStoreCurrency, setStorePriceSource, setIsStore, resetStore } =
    useStorePresistStore(
      useShallow((state) => ({
        setStoreId: state.setStoreId,
        setStoreName: state.setStoreName,
        setStoreCurrency: state.setStoreCurrency,
        setStorePriceSource: state.setStorePriceSource,
        setIsStore: state.setIsStore,
        resetStore: state.resetStore,
      }))
    )

  const { resetWallet } = useWalletPresistStore(
    useShallow((state) => ({
      resetWallet: state.resetWallet,
    }))
  )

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

  const finishLogin = async (user: { id: number; email: string; username: string }) => {
    // Session cookie is already set — load store before flipping isLogin so the
    // auth-redirect hook cannot full-reload mid-setup (that caused 2FA → dashboard → login).
    const store_resp: any = await axios.get(Http.find_store, {
      params: {
        user_id: user.id,
      },
    })

    if (!store_resp.result) {
      showSnack('error', t('auth.storeNotFound'))
      return
    }

    setUserId(user.id)
    setUserEmail(user.email)
    setUsername(user.username)

    if (store_resp.data.length > 0) {
      const preferred = pickPreferredStore(user.id, store_resp.data as { id: number }[])
      const store = preferred || store_resp.data[0]
      setStoreId(store.id)
      setStoreName(store.name)
      setStoreCurrency(store.currency)
      setStorePriceSource(store.priceSource)
      setIsStore(true)
      rememberLastStore(user.id, store.id)

      await syncWalletForStore(store.id)
      setIsLogin(true)
      await router.replace('/dashboard')
      return
    }

    resetStore()
    resetWallet()
    setIsLogin(true)
    await router.replace('/stores/create')
  }

  const consumeCode = async (codeRaw: string, opts?: { silentEmpty?: boolean }) => {
    const normalized = normalizeLoginCodeInput(codeRaw)
    if (normalized.length !== 8) {
      if (!opts?.silentEmpty) showSnack('error', t('auth.invalidLoginCode'))
      return false
    }

    try {
      setLoading(true)
      const response: any = await axios.post(Http.consume_login_code, {
        code: normalized,
      })

      if (response.result) {
        await finishLogin(response.data)
        return true
      }

      if (response.data?.requiresEmailVerification) {
        if (response.data?.email) setEmail(String(response.data.email))
        setNeedsEmailVerify(true)
        showSnack('error', t('auth.needVerifyBeforeSignIn'))
        return false
      }

      showSnack('error', response.message || t('auth.invalidOrExpiredLoginCode'))
      return false
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
      return false
    } finally {
      setLoading(false)
    }
  }

  const onResendVerifyEmail = async () => {
    if (!email || !IsValidEmail(email)) {
      showSnack('error', t('auth.invalidEmail'))
      return
    }
    try {
      setResendingVerify(true)
      const response: any = await axios.post(Http.send_verify_email, { email })
      if (response.result) {
        showSnack('success', t('auth.verifySent'))
      } else {
        showSnack('error', response.message || t('auth.unableSendVerify'))
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setResendingVerify(false)
    }
  }

  useEffect(() => {
    if (!router.isReady || autoCodeTried) return
    const q = router.query.code
    const fromQuery = Array.isArray(q) ? q[0] : q
    if (!fromQuery) {
      setAutoCodeTried(true)
      return
    }

    setAutoCodeTried(true)
    setMode('code')
    setLoginCode(formatLoginCodeInput(String(fromQuery)))
    void consumeCode(String(fromQuery))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.code, autoCodeTried])

  const onLogin = async () => {
    if (!email || email === '' || !IsValidEmail(email)) {
      showSnack('error', t('auth.invalidEmail'))
      return
    }

    if (!password || !isValidPassword(password)) {
      showSnack('error', t('auth.invalidPassword'))
      return
    }

    try {
      setLoading(true)

      const response: any = await axios.post(Http.login, {
        email: email,
        password: password,
      })

      if (response.data?.requiresEmailVerification) {
        if (response.data?.email) setEmail(String(response.data.email))
        setNeedsEmailVerify(true)
        showSnack('error', t('auth.needVerifyBeforeSignIn'))
        return
      }

      if (response.data?.requires2fa) {
        setNeedsEmailVerify(false)
        setMode('2fa')
        showSnack('success', t('auth.enterAuthenticatorCode'))
        return
      }

      if (response.result) {
        setNeedsEmailVerify(false)
        await finishLogin(response.data)
      } else {
        showSnack('error', response.message || t('auth.invalidCredentials'))
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const onVerify2fa = async () => {
    if (!totpCode || totpCode.length < 6) {
      showSnack('error', t('auth.invalidAuthenticatorCode'))
      return
    }

    try {
      setLoading(true)
      const response: any = await axios.post(Http.verify_2fa, {
        code: totpCode,
      })

      if (response.data?.requiresEmailVerification) {
        if (response.data?.email) setEmail(String(response.data.email))
        setNeedsEmailVerify(true)
        setMode('password')
        showSnack('error', t('auth.needVerifyBeforeSignIn'))
        return
      }

      if (response.result) {
        await finishLogin(response.data)
      } else {
        showSnack('error', response.message || t('auth.invalidAuthenticatorCodeReply'))
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const title =
    mode === '2fa'
      ? t('auth.twoFactorTitle')
      : mode === 'code'
        ? t('auth.loginCodeTitle')
        : t('auth.signIn')

  const subtitle =
    mode === '2fa'
      ? t('auth.twoFactorSubtitle')
      : mode === 'code'
        ? t('auth.loginCodeSubtitle')
        : t('auth.signInSubtitle')

  return (
    <AuthShell title={title} subtitle={subtitle}>
      {mode === 'password' ? (
        <div className="space-y-5">
          {needsEmailVerify && (
            <Alert className="border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
              <AlertDescription className="space-y-3 text-amber-950 dark:text-amber-100/90">
                <p>{t('auth.needVerifyBanner')}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100/80 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100 dark:hover:bg-amber-900/50"
                    disabled={resendingVerify}
                    onClick={() => void onResendVerifyEmail()}
                  >
                    {resendingVerify ? t('common.sending') : t('auth.resendEmail')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-amber-950 hover:bg-amber-100/60 dark:text-amber-100 dark:hover:bg-amber-900/40"
                    asChild
                  >
                    <Link href={`/verify-email?email=${encodeURIComponent(email || '')}`}>
                      {t('auth.openVerifyPage')}
                    </Link>
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="email">{t('auth.email')}</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setNeedsEmailVerify(false)
              }}
              placeholder="you@example.com"
              className="h-11 border-slate-200 bg-white"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">{t('auth.password')}</Label>
              <Link
                href="/forgot-password"
                className="text-sm text-slate-500 transition-colors hover:text-teal-800"
              >
                {t('auth.forgotPassword')}
              </Link>
            </div>

            <div className="relative">
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onLogin()
                }}
                className="h-11 border-slate-200 bg-white pr-10"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700"
                aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button
            className="h-11 w-full bg-teal-800 text-white hover:bg-teal-700"
            size="lg"
            onClick={onLogin}
            disabled={loading}
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {loading ? t('auth.signingIn') : t('auth.signIn')}
          </Button>

          <Button
            className="h-11 w-full"
            size="lg"
            variant="ghost"
            onClick={() => setMode('code')}
            disabled={loading}
          >
            {t('auth.useLoginCode')}
          </Button>

          {process.env.NEXT_PUBLIC_DISABLE_PUBLIC_REGISTRATION !== 'true' && (
            <p className="text-center text-sm text-slate-500">
              {t('auth.newHere')}{' '}
              <Link href="/register" className="font-medium text-teal-800 hover:text-teal-700">
                {t('auth.createAccount')}
              </Link>
            </p>
          )}
        </div>
      ) : null}

      {mode === '2fa' ? (
        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="totp">{t('auth.authenticatorCode')}</Label>
            <Input
              id="totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onVerify2fa()
              }}
              placeholder="123456"
              className="h-11 border-slate-200 bg-white text-center font-mono text-lg tracking-[0.35em]"
            />
          </div>

          <Button
            className="h-11 w-full bg-teal-800 text-white hover:bg-teal-700"
            size="lg"
            onClick={onVerify2fa}
            disabled={loading}
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('auth.verifyContinue')}
          </Button>

          <Button
            className="h-11 w-full"
            size="lg"
            variant="ghost"
            onClick={() => {
              setMode('password')
              setTotpCode('')
            }}
          >
            {t('auth.backToSignIn')}
          </Button>
        </div>
      ) : null}

      {mode === 'code' ? (
        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="login-code">{t('auth.loginCode')}</Label>
            <Input
              id="login-code"
              autoComplete="one-time-code"
              value={loginCode}
              onChange={(e) => setLoginCode(formatLoginCodeInput(e.target.value))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void consumeCode(loginCode)
              }}
              placeholder="ABCD-EFGH"
              className="h-11 border-slate-200 bg-white text-center font-mono text-lg tracking-[0.25em]"
            />
          </div>

          <Button
            className="h-11 w-full bg-teal-800 text-white hover:bg-teal-700"
            size="lg"
            onClick={() => void consumeCode(loginCode)}
            disabled={loading || normalizeLoginCodeInput(loginCode).length !== 8}
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('auth.signInWithCode')}
          </Button>

          <Button
            className="h-11 w-full"
            size="lg"
            variant="ghost"
            onClick={() => {
              setMode('password')
              setLoginCode('')
            }}
          >
            {t('auth.backToPasswordSignIn')}
          </Button>
        </div>
      ) : null}
    </AuthShell>
  )
}

export default Login
