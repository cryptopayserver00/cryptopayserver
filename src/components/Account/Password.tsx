import { useState } from 'react'
import { Eye, EyeOff, Lock, KeyRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SectionHeader } from '@/components/Common/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useSnackPresistStore, useUserPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { isValidPassword } from '@/utils/verify'
import { useShallow } from 'zustand/react/shallow'

const Password = () => {
  const { t } = useTranslation()
  const [oldPwd, setOldPwd] = useState('')
  const [newPwd, setNewPwd] = useState('')
  const [confirmNewPwd, setConfirmNewPwd] = useState('')
  const [showOld, setShowOld] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)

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

  const onClickUpdatePassword = async () => {
    try {
      if (
        !oldPwd ||
        !newPwd ||
        !confirmNewPwd ||
        newPwd !== confirmNewPwd ||
        oldPwd === newPwd ||
        !isValidPassword(oldPwd) ||
        !isValidPassword(newPwd) ||
        !isValidPassword(confirmNewPwd)
      ) {
        setSnackSeverity('error')
        setSnackMessage(t('common.confirmInput'))
        setSnackOpen(true)
        return
      }

      setIsUpdating(true)

      const response: any = await axios.put(Http.update_user_password_by_userid, {
        user_id: userId,
        old_password: oldPwd,
        new_password: newPwd,
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('common.updatedSuccessfully'))
        setSnackOpen(true)
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('common.updateFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setIsUpdating(false)
      clearData()
    }
  }

  const clearData = () => {
    setOldPwd('')
    setNewPwd('')
    setConfirmNewPwd('')
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <SectionHeader
        title={t('account.password.title')}
        description={t('account.password.description')}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <KeyRound className="h-4 w-4" />
            {t('account.password.cardTitle')}
          </CardTitle>
          <CardDescription>{t('account.password.cardDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="old-password">{t('account.password.currentPassword')}</Label>
            <div className="relative">
              <Input
                id="old-password"
                type={showOld ? 'text' : 'password'}
                value={oldPwd}
                onChange={(e) => setOldPwd(e.target.value)}
                placeholder={t('account.password.placeholderCurrent')}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowOld(!showOld)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              >
                {showOld ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-password">{t('account.password.newPassword')}</Label>
            <div className="relative">
              <Input
                id="new-password"
                type={showNew ? 'text' : 'password'}
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder={t('account.password.placeholderNew')}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm-password">{t('account.password.confirmNewPassword')}</Label>
            <div className="relative">
              <Input
                id="confirm-password"
                type={showConfirm ? 'text' : 'password'}
                value={confirmNewPwd}
                onChange={(e) => setConfirmNewPwd(e.target.value)}
                placeholder={t('account.password.placeholderConfirm')}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {confirmNewPwd && newPwd !== confirmNewPwd && (
              <p className="text-xs text-destructive">{t('account.password.passwordsMismatch')}</p>
            )}
          </div>

          <div className="pt-2">
            <Button onClick={onClickUpdatePassword} disabled={isUpdating} className="gap-2">
              <Lock className="h-4 w-4" />
              {isUpdating ? t('common.updating') : t('account.password.updatePassword')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export default Password