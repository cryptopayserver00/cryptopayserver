import { useEffect, useState } from 'react'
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
        title: 'Reset two-factor authentication',
        description: 'Confirm with your account password and current authenticator code.',
        fields: [
          { id: 'password', label: 'Account password', type: 'password' },
          { id: 'totp', label: 'Authenticator code', type: 'text', autoComplete: 'one-time-code' },
        ],
        confirmLabel: 'Reset 2FA',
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
        setSnackMessage('Reset successful!')
        setSnackOpen(true)
        await init(userId)
        setPage(2)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Reset failed!')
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
          title: isSetup ? 'Replace authenticator' : 'Enable two-factor authentication',
          description: 'Enter your account password to save this authenticator.',
          fields: isSetup
            ? [
                { id: 'password', label: 'Account password', type: 'password' },
                {
                  id: 'totp',
                  label: 'Current authenticator code',
                  type: 'text',
                  autoComplete: 'one-time-code',
                },
              ]
            : [{ id: 'password', label: 'Account password', type: 'password' }],
          confirmLabel: 'Save',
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
          setSnackMessage('Saved successfully!')
          setSnackOpen(true)
          await init(userId)
        } else {
          setSnackSeverity('error')
          setSnackMessage(response.message || 'Authentication failed!')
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
      setSnackMessage('Verification failed!')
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
      setSnackMessage('Copied successfully')
      setSnackSeverity('success')
      setSnackOpen(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setSnackSeverity('error')
      setSnackMessage('Failed to copy')
      setSnackOpen(true)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {page === 1 && (
        <>
          <SectionHeader
            title="Two-factor authentication"
            description="Add a second proof on login with an authenticator app or a FIDO2 security device."
          />

          <GuideChecklist
            guideId="account-2fa"
            storeId={storeId || undefined}
            compact
            title="2FA setup guide"
            description="Required for anyone who can approve payouts or broadcast transactions."
            steps={[
              {
                id: 'app',
                title: 'Install an authenticator app',
                description: 'Authy, 1Password, Google Authenticator, etc.',
                markable: true,
              },
              {
                id: 'scan',
                title: 'Scan the QR (or enter the secret) and confirm a 6-digit code',
                done: isSetup,
                markable: true,
              },
              {
                id: 'backup',
                title: 'Keep a recovery path',
                description: 'Store account password + a backup of the TOTP secret offline.',
                markable: true,
              },
            ]}
          />

          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-muted-foreground" />
              <h3 className="text-base font-medium">App-based 2FA</h3>
            </div>

            {isSetup ? (
              <div className="space-y-4">
                <Card className="border-destructive/40">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <ShieldOff className="h-4 w-4 text-destructive" />
                      Disable 2FA
                    </CardTitle>
                    <CardDescription>
                      Re-enabling will not require you to reconfigure your app.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button
                      variant="destructive"
                      onClick={onClickResetApp}
                      disabled={isResetting}
                      className="gap-2"
                    >
                      <ShieldOff className="h-4 w-4" />
                      {isResetting ? 'Disabling...' : 'Disable'}
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <RefreshCw className="h-4 w-4" />
                      Reset app
                    </CardTitle>
                    <CardDescription>
                      Invalidates the current authenticator configuration. Useful if you believe
                      your authenticator settings were compromised.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button
                      variant="outline"
                      onClick={onClickResetApp}
                      disabled={isResetting}
                      className="gap-2 border-amber-500/50 text-amber-600 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-950/30"
                    >
                      <RefreshCw className="h-4 w-4" />
                      {isResetting ? 'Resetting...' : 'Reset'}
                    </Button>
                  </CardContent>
                </Card>

              </div>
            ) : (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Shield className="h-4 w-4 text-green-600" />
                    Enable 2FA
                  </CardTitle>
                  <CardDescription>
                    Using apps such as Google or Microsoft Authenticator.
                  </CardDescription>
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
                    Enable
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
            title="Enable authenticator app"
            description="Follow the steps below to set up two-factor authentication."
            actions={
              <Button variant="outline" onClick={() => setPage(1)} className="gap-2">
                <ArrowLeft className="h-4 w-4" />
                Back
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
                  <p className="text-sm font-medium">Download a two-factor authenticator app</p>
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
                      Android
                    </Link>{' '}
                    or{' '}
                    <Link
                      href="https://apps.apple.com/us/app/authy/id494168017"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      iOS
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
                      Android
                    </Link>{' '}
                    or{' '}
                    <Link
                      href="https://apps.apple.com/us/app/microsoft-authenticator/id983156458"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      iOS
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
                      Android
                    </Link>{' '}
                    or{' '}
                    <Link
                      href="https://apps.apple.com/us/app/google-authenticator/id388497605"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      iOS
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
                    Scan the QR Code or enter the key into your authenticator app
                  </p>
                </div>

                <div className="ml-10 space-y-4">
                  <div className="space-y-2">
                    <Label>Secret key</Label>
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
                    Enter the verification code from your authenticator app
                  </p>
                </div>

                <div className="ml-10 space-y-4">
                  <div className="space-y-2 max-w-xs">
                    <Label htmlFor="code">Verification Code</Label>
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
                    {isVerifying ? 'Verifying...' : 'Verify'}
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
