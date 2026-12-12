import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Eye, EyeOff, X } from 'lucide-react'
import { useSnackPresistStore, useWalletPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { isValidPassword } from '@/utils/verify'

import { ManagePageHeader } from '@/components/Wallets/Manage/ManagePageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useShallow } from 'zustand/react/shallow'

const ManagePassword = () => {
  const { t } = useTranslation()
  const [password, setPassword] = useState<string>('')
  const [isPassword, setIsPassword] = useState<boolean>(false)
  const [openSetPassword, setOpenSetPassword] = useState<boolean>(false)
  const [showPassword, setShowPassword] = useState(false)

  const { walletId } = useWalletPresistStore(
    useShallow((state) => ({
      walletId: state.walletId,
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

  const onClickSetPassword = async () => {
    try {
      if (!password || !isValidPassword(password)) {
        showSnack('error', t('wallets.manage.password.invalidPassword'))
        return
      }

      let oldPassword = ''
      let accountPassword = ''
      if (isPassword) {
        const { promptWalletPasswordIfNeeded } = await import('@/utils/wallet-password')
        const entered = await promptWalletPasswordIfNeeded(walletId)
        if (!entered) return
        oldPassword = entered
      } else {
        const { promptAccountPassword } = await import('@/utils/wallet-password')
        const entered = await promptAccountPassword(t('wallets.manage.password.promptAccountPassword'))
        if (!entered) return
        accountPassword = entered
      }

      const response: any = await axios.put(Http.update_pwd_by_wallet_id, {
        wallet_id: walletId,
        password: password,
        old_password: oldPassword,
        account_password: accountPassword,
      })
      if (response.result) {
        showSnack('success', t('common.updatedSuccessfully'))
        await init(walletId)
        setOpenSetPassword(false)
      } else {
        showSnack('error', response.message || t('common.updateFailed'))
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    }
  }

  const init = async (walletId: number) => {
    setPassword('')

    try {
      const response: any = await axios.get(Http.find_wallet_by_id, {
        params: {
          id: walletId,
        },
      })

      if (response.result && (response.data.hasPassword || response.data.password)) {
        setIsPassword(true)
      } else {
        setIsPassword(false)
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    }
  }

  useEffect(() => {
    init(walletId)
  }, [walletId])

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <ManagePageHeader
        title={t('wallets.manage.password.title')}
        description={t('wallets.manage.password.description')}
      />

      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium">{t('wallets.manage.password.statusLabel')}</p>
              <p className="text-sm text-muted-foreground">
                {isPassword
                  ? t('wallets.manage.password.passwordSet')
                  : t('wallets.manage.password.passwordNotSet')}
              </p>
            </div>
            {isPassword ? (
              <Check className="h-5 w-5 shrink-0 text-green-600" />
            ) : (
              <X className="h-5 w-5 shrink-0 text-destructive" />
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t pt-4">
            <p className="font-medium">{t('wallets.manage.password.actionsLabel')}</p>
            <Button
              className="bg-teal-800 hover:bg-teal-700"
              onClick={() => setOpenSetPassword(true)}
            >
              {isPassword
                ? t('wallets.manage.password.changePassword')
                : t('wallets.manage.password.setPassword')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={openSetPassword} onOpenChange={setOpenSetPassword}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {isPassword
                ? t('wallets.manage.password.changePassword')
                : t('wallets.manage.password.setPassword')}
            </DialogTitle>
            <DialogDescription>{t('wallets.manage.password.dialogDescription')}</DialogDescription>
          </DialogHeader>

          <div className="relative">
            <Input
              autoFocus
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void onClickSetPassword()
              }}
              className="pr-10"
            />
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowPassword((show) => !show)}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
              aria-label={
                showPassword
                  ? t('wallets.manage.password.hidePassword')
                  : t('wallets.manage.password.showPassword')
              }
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenSetPassword(false)}>
              {t('common.cancel')}
            </Button>
            <Button className="bg-teal-800 hover:bg-teal-700" onClick={() => void onClickSetPassword()}>
              {t('common.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default ManagePassword
