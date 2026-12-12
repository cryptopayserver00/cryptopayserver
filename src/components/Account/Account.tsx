'use client'

import { useEffect, useState, useRef } from 'react'
import { Upload, Trash2, Save } from 'lucide-react'
import { SectionHeader } from '@/components/Common/PageHeader'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useSnackPresistStore, useStorePresistStore, useWalletPresistStore } from '@/lib/store'
import { useUserPresistStore } from '@/lib/store/user'
import { FILE_TYPE } from '@/packages/constants'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'
import { useAbortableEffect } from '@/hooks/useAbortableEffect'
import { useTranslation } from 'react-i18next'

const MainAccount = () => {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [profileUrl, setProfileUrl] = useState('')
  const [emailVerified, setEmailVerified] = useState(true)
  const [isUploading, setIsUploading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isSendingVerify, setIsSendingVerify] = useState(false)

  const [openDeleteDialog, setOpenDeleteDialog] = useState(false)
  const [confirmText, setConfirmText] = useState('')

  const fileInputRef = useRef<HTMLInputElement>(null)

  const { userId, resetUser } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
      resetUser: state.resetUser,
    }))
  )

  const { resetStore } = useStorePresistStore(
    useShallow((state) => ({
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

  const onClickSendVerifyEmail = async () => {
    try {
      setIsSendingVerify(true)
      const response: any = await axios.post(Http.send_verify_email, {})
      if (response.result) {
        if (response.data?.alreadyVerified) {
          setEmailVerified(true)
          showSnack('success', 'Email is already verified')
        } else {
          showSnack('success', 'Verification email sent')
        }
      } else {
        showSnack('error', response.message || 'Unable to send verification email')
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setIsSendingVerify(false)
    }
  }

  const onClickSave = async () => {
    try {
      setIsSaving(true)
      const response: any = await axios.put(Http.update_user_by_userid, {
        user_id: userId,
        username: name,
        profile_picture_url: profileUrl,
      })

      if (response.result) {
        showSnack('success', 'Updated successfully!')
      } else {
        showSnack('error', 'Update failed!')
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setIsSaving(false)
    }
  }

  const onClickDeleteAccount = async () => {
    try {
      const { promptAccountPassword } = await import('@/utils/wallet-password')
      const password = await promptAccountPassword(
        'Enter your account password to delete this account'
      )
      if (!password) return

      setIsDeleting(true)
      const response: any = await axios.put(Http.delete_user_by_userid, {
        user_id: userId,
        password,
      })

      if (response.result) {
        resetUser()
        resetStore()
        resetWallet()
        showSnack('success', 'Deleted successfully!')
        setOpenDeleteDialog(false)
        setTimeout(() => {
          window.location.href = '/login'
        }, 1000)
      } else {
        showSnack('error', response.message || 'Delete failed!')
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setIsDeleting(false)
    }
  }

  const init = async (nextUserId: number, signal?: AbortSignal) => {
    if (!nextUserId) return
    try {
      const response: any = await axios.get(Http.find_user_by_userid, {
        params: {
          user_id: nextUserId,
        },
        signal,
      })

      if (signal?.aborted) return
      if (response.result) {
        setName(response.data.username)
        setEmail(response.data.email)
        setProfileUrl(response.data.profilePictureUrl)
        setEmailVerified(Boolean(response.data.emailVerified))
      }
    } catch (e: any) {
      // Logout clears the session then resets userId — ignore expected aborts/401s.
      if (signal?.aborted || e?.code === 'ERR_CANCELED' || e?.name === 'CanceledError') return
      if (e?.response?.status === 401) return
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    }
  }

  useAbortableEffect((signal) => {
    void init(userId, signal)
  }, [userId])

  const uploadFile = async (files: FileList | null) => {
    try {
      if (!files || files.length !== 1) {
        showSnack('error', 'At least one file is required')
        return
      }

      setIsUploading(true)
      const formData = new FormData()
      formData.append('file', files[0])

      const response: any = await axios.post(Http.upload_file, formData, {
        params: {
          file_type: FILE_TYPE.Image,
        },
      })

      if (response.result && response.data.urls[0] !== '') {
        const nextUrl = response.data.urls[0] as string
        setProfileUrl(nextUrl)

        // Persist immediately — upload alone only updates local preview state.
        const saveResp: any = await axios.put(Http.update_user_by_userid, {
          user_id: userId,
          username: name,
          profile_picture_url: nextUrl,
        })
        if (saveResp.result) {
          showSnack('success', 'Profile photo updated')
        } else {
          showSnack('error', 'Uploaded, but failed to save profile. Click Save changes.')
        }
      } else {
        showSnack('error', response?.message || 'Upload Failed')
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  const handleOpenChange = (open: boolean) => {
    setOpenDeleteDialog(open)
    if (!open) {
      setConfirmText('')
    }
  }

  const isConfirmMatched = confirmText === email

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <SectionHeader
        title={t('account.profile')}
        description={t('account.profileDesc')}
        actions={
          <Button onClick={() => void onClickSave()} disabled={isSaving} className="gap-2">
            <Save className="h-4 w-4" />
            {isSaving ? t('account.saving') : t('account.saveChanges')}
          </Button>
        }
      />

      {!emailVerified && (
        <Alert className="border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          <AlertTitle className="text-amber-950 dark:text-amber-50">{t('account.verifyTitle')}</AlertTitle>
          <AlertDescription className="space-y-3 text-amber-900 dark:text-amber-100/90">
            <p>{t('account.verifyBody', { email })}</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100/80 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100 dark:hover:bg-amber-900/50"
              disabled={isSendingVerify || !email}
              onClick={() => void onClickSendVerifyEmail()}
            >
              {isSendingVerify ? t('common.sending') : t('account.sendVerify')}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t('account.profile')}</CardTitle>
          <CardDescription>{t('account.profileDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-6">
            <Avatar className="h-20 w-20 border">
              <AvatarImage src={profileUrl || undefined} alt={name || 'Profile'} />
              <AvatarFallback className="text-lg">
                {name ? name.charAt(0).toUpperCase() : 'U'}
              </AvatarFallback>
            </Avatar>

            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="gap-2"
                >
                  <Upload className="h-4 w-4" />
                  {isUploading ? 'Uploading...' : 'Upload photo'}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => uploadFile(e.target.files)}
                />
              </div>
              <p className="text-xs text-muted-foreground">JPG, PNG or GIF. Max size 5MB.</p>
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <Label htmlFor="email">{t('auth.email')}</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              disabled
            />
            <p className="text-xs text-muted-foreground">
              {emailVerified ? t('account.emailVerified') : t('account.emailNotVerified')}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="name">{t('account.displayName')}</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="border-destructive/50">
        <CardHeader>
          <CardTitle className="text-destructive">{t('account.dangerZone')}</CardTitle>
          <CardDescription>{t('account.dangerDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between rounded-lg border border-destructive/30 bg-destructive/5 p-4">
            <div className="space-y-1">
              <p className="font-medium">{t('account.deleteAccount')}</p>
              <p className="text-sm text-muted-foreground">{t('account.deleteHint')}</p>
            </div>
            <Button
              variant="destructive"
              onClick={() => setOpenDeleteDialog(true)}
              disabled={isDeleting}
              className="shrink-0 gap-2"
            >
              <Trash2 className="h-4 w-4" />
              {t('account.deleteAccount')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={openDeleteDialog} onOpenChange={handleOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('account.deleteConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('account.deleteConfirmBody')}</AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-2 py-2">
            <Label htmlFor="confirm-email" className="text-sm">
              {t('account.typeEmailConfirm', { email })}
            </Label>
            <Input
              id="confirm-email"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoComplete="off"
              autoFocus
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={!isConfirmMatched || isDeleting}
              onClick={(e) => {
                e.preventDefault()
                onClickDeleteAccount()
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? t('account.deleting') : t('account.deleteAccount')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default MainAccount
