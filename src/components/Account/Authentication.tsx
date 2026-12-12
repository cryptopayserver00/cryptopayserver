import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowLeft, Copy, Check, Shield, ShieldOff, RefreshCw, Smartphone } from 'lucide-react'
import { SectionHeader } from '@/components/Common/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { GenerateAuthenticatorSecret, VerifyAuthenticator } from '@/utils/totp'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'
import { GuideChecklist } from '@/components/Guide/GuideChecklist'

const Authentication = () => {
  const { t } = useTranslation()
  const [page, setPage] = useState<number>(1)
  const [isSetup, setIsSetup] = useState<boolean>(false)
  const [text, setText] = useState<string>('')
  const [qrCode, setQrCode] = useState<string>('')
  const [code, setCode] = useState<string>('')
  const [copied, setCopied] = useState(false)
  const [isVerifying, setIsVerifying] = useState(false)
  const [isResetting, setIsResetting] = useState(false)

  const { userEmail, userId } = useUserPresistStore(
    useShallow((state) => ({
      userEmail: state.userEmail,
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
  const { storeId } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
    }))
  )

  const init = async (userId: number) => {
    try {
      const response: any = await axios.get(Http.find_user_by_userid, {
        params: {
          user_id: userId
        },
      })

      if (response.result && response.data.hasAuthenticator) {
        setIsSetup(true)
        setText('')
        setQrCode('')
        setPage(1)
      } else {
        setIsSetup(false)
        const token = GenerateAuthenticatorSecret()
        setText(token)
        const link = `otpauth://totp/CryptoPayServer:${userEmail}?secret=${token}&issuer=CryptoPayServer&digits=6`
        setQrCode(link)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  useEffect(() => {
    init(userId)
  }, [userId])

  const onClickResetApp = async () => {
    try {
      const { requestSecretPrompt } = await import('@/lib/store/secret-prompt')
      const secrets = await requestSecretPrompt({
        title: t('account.security.promptResetTitle'),
        description: t('account.security.promptResetDesc'),
        fields: [
          { id: 'password', label: t('account.security.promptAccountPassword'), type: 'password' },
          {
            id: 'totp',
            label: t('account.security.promptAuthenticatorCode'),
            type: 'text',
            autoComplete: 'one-time-code',
          },
        ],
        confirmLabel: t('account.security.promptResetConfirm'),
      })
      if (!secrets) return
      const accountPassword = secrets.password
      const totpCode = secrets.totp
      if (!accountPassword || !totpCode) return

      setIsResetting(true)
      const response: any = await axios.put(Http.update_user_by_userid, {
        user_id: userId,
        authenticator: '',
        password: accountPassword,
        totp_code: totpCode,
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('account.security.resetSuccessful'))
        setSnackOpen(true)
        await init(userId)
        setPage(2)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('account.security.resetFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setIsResetting(false)
    }
  }

  const onClickVerify = async () => {
    if (!text || !code) return

    if (VerifyAuthenticator(code, text)) {
      try {
        const { requestSecretPrompt } = await import('@/lib/store/secret-prompt')
        const secrets = await requestSecretPrompt({
          title: isSetup
            ? t('account.security.promptReplaceTitle')
            : t('account.security.promptEnableTitle'),
          description: t('account.security.promptSaveDesc'),
          fields: isSetup
            ? [
                { id: 'password', label: t('account.security.promptAccountPassword'), type: 'password' },
                {
                  id: 'totp',
                  label: t('account.security.promptCurrentTotp'),
                  type: 'text',
                  autoComplete: 'one-time-code',
                },
              ]
            : [{ id: 'password', label: t('account.security.promptAccountPassword'), type: 'password' }],
          confirmLabel: t('account.security.promptSave'),
        })
        if (!secrets) return
        const accountPassword = secrets.password
        if (!accountPassword) return

        setIsVerifying(true)
        const payload: Record<string, string | number> = {
          user_id: userId,
          authenticator: text,
          password: accountPassword,
          setup_totp_code: code,
        }
        // Replacing an existing authenticator requires the old TOTP as well.
        if (isSetup) {
          const totpCode = secrets.totp
          if (!totpCode) {
            setIsVerifying(false)
            return
          }
          payload.current_totp_code = totpCode
        }

        const response: any = await axios.put(Http.update_user_by_userid, payload)

        if (response.result) {
          setSnackSeverity('success')
          setSnackMessage(t('account.security.savedSuccessfully'))
          setSnackOpen(true)
          await init(userId)
        } else {
          setSnackSeverity('error')
          setSnackMessage(response.message || t('account.security.authFailed'))
          setSnackOpen(true)
        }
      } catch (e) {
        setSnackSeverity('error')
        setSnackMessage(getApiErrorMessage(e))
        setSnackOpen(true)
        console.error(e)
      } finally {
        setIsVerifying(false)
        clearData()
      }
    } else {
      setSnackMessage(t('account.security.verificationFailed'))
      setSnackSeverity('error')
      setSnackOpen(true)
    }
  }

  const clearData = () => {
    setCode('')
  }

  const copySecret = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setSnackMessage(t('common.copySuccess'))
      setSnackSeverity('success')
      setSnackOpen(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setSnackSeverity('error')
      setSnackMessage(t('common.copyFailed'))
      setSnackOpen(true)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {page === 1 && (
        <>
          <SectionHeader
            title={t('account.security.title')}
            description={t('account.security.description')}
          />

          <GuideChecklist
            guideId="account-2fa"
            storeId={storeId || undefined}
            compact
            title={t('account.security.guideTitle')}
            description={t('account.security.guideDescription')}
            steps={[
              {
                id: 'app',
                title: t('account.security.guideStepApp'),
                description: t('account.security.guideStepAppDesc'),
                markable: true,
              },
              {
                id: 'scan',
                title: t('account.security.guideStepScan'),
                done: isSetup,
                markable: true,
              },
              {
                id: 'backup',
                title: t('account.security.guideStepBackup'),
                description: t('account.security.guideStepBackupDesc'),
                markable: true,
              },
            ]}
          />

          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-muted-foreground" />
              <h3 className="text-base font-medium">{t('account.security.app2fa')}</h3>
            </div>

            {isSetup ? (
              <div className="space-y-4">
                <Card className="border-destructive/40">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <ShieldOff className="h-4 w-4 text-destructive" />
                      {t('account.security.disableTitle')}
                    </CardTitle>
                    <CardDescription>{t('account.security.disableDesc')}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button
                      variant="destructive"
                      onClick={onClickResetApp}
                      disabled={isResetting}
                      className="gap-2"
                    >
                      <ShieldOff className="h-4 w-4" />
                      {isResetting ? t('common.disabling') : t('account.security.disable')}
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <RefreshCw className="h-4 w-4" />
                      {t('account.security.resetTitle')}
                    </CardTitle>
                    <CardDescription>{t('account.security.resetDesc')}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button
                      variant="outline"
                      onClick={onClickResetApp}
                      disabled={isResetting}
                      className="gap-2 border-amber-500/50 text-amber-600 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-950/30"
                    >
                      <RefreshCw className="h-4 w-4" />
                      {isResetting ? t('common.resetting') : t('account.security.reset')}
                    </Button>
                  </CardContent>
                </Card>

              </div>
            ) : (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Shield className="h-4 w-4 text-green-600" />
                    {t('account.security.enableTitle')}
                  </CardTitle>
                  <CardDescription>{t('account.security.enableDesc')}</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    onClick={() => {
                      setPage(2)
                      clearData()
                    }}
                    className="gap-2"
                  >
                    <Shield className="h-4 w-4" />
                    {t('account.security.enable')}
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        </>
      )}

      {page === 2 && (
        <>
          <SectionHeader
            title={t('account.security.setupTitle')}
            description={t('account.security.setupDescription')}
            actions={
              <Button variant="outline" onClick={() => setPage(1)} className="gap-2">
                <ArrowLeft className="h-4 w-4" />
                {t('common.back')}
              </Button>
            }
          />

          <Card>
            <CardContent className="pt-6 space-y-8">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                    1
                  </span>
                  <p className="text-sm font-medium">{t('account.security.step1')}</p>
                </div>
                <ul className="ml-10 space-y-1.5 text-sm text-muted-foreground">
                  <li>
                    Authy for{' '}
                    <Link
                      href="https://play.google.com/store/apps/details?id=com.authy.authy"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {t('account.security.android')}
                    </Link>{' '}
                    or{' '}
                    <Link
                      href="https://apps.apple.com/us/app/authy/id494168017"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {t('account.security.ios')}
                    </Link>
                  </li>
                  <li>
                    Microsoft Authenticator for{' '}
                    <Link
                      href="https://play.google.com/store/apps/details?id=com.azure.authenticator"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {t('account.security.android')}
                    </Link>{' '}
                    or{' '}
                    <Link
                      href="https://apps.apple.com/us/app/microsoft-authenticator/id983156458"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {t('account.security.ios')}
                    </Link>
                  </li>
                  <li>
                    Google Authenticator for{' '}
                    <Link
                      href="https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2&hl=en"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {t('account.security.android')}
                    </Link>{' '}
                    or{' '}
                    <Link
                      href="https://apps.apple.com/us/app/google-authenticator/id388497605"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {t('account.security.ios')}
                    </Link>
                  </li>
                </ul>
              </div>

              <Separator />

              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                    2
                  </span>
                  <p className="text-sm font-medium">
                    {t('account.security.step2')}
                  </p>
                </div>

                <div className="ml-10 space-y-4">
                  <div className="space-y-2">
                    <Label>{t('account.security.secretKey')}</Label>
                    <div className="flex gap-2">
                      <Input value={text} readOnly className="font-mono text-sm" />
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={copySecret}
                        className="shrink-0"
                      >
                        {copied ? (
                          <Check className="h-4 w-4 text-green-500" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="inline-flex rounded-xl border bg-white p-4 shadow-sm">
                    <QRCodeSVG
                      value={qrCode}
                      width={200}
                      height={200}
                      // imageSettings={{
                      //   src: '',
                      //   width: 35,
                      //   height: 35,
                      //   excavate: false,
                      // }}
                    />
                  </div>
                </div>
              </div>

              <Separator />

              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                    3
                  </span>
                  <p className="text-sm font-medium">
                    {t('account.security.step3')}
                  </p>
                </div>

                <div className="ml-10 space-y-4">
                  <div className="space-y-2 max-w-xs">
                    <Label htmlFor="code">{t('account.security.verificationCode')}</Label>
                    <Input
                      id="code"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="000000"
                      maxLength={6}
                      className="font-mono tracking-widest text-center text-lg"
                    />
                  </div>

                  <Button onClick={onClickVerify} disabled={isVerifying || !code} className="gap-2">
                    <Shield className="h-4 w-4" />
                    {isVerifying ? t('common.verifying') : t('common.verify')}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

export default Authentication
