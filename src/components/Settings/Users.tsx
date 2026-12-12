import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { IsValidEmail } from '@/utils/verify'
import { useShallow } from 'zustand/react/shallow'
import { GuideChecklist } from '@/components/Guide/GuideChecklist'

export const Users = () => {
  const { t } = useTranslation()
  const [email, setEmail] = useState<string>('')
  const [userRole, setUserRole] = useState<string>('')
  const [role, setRole] = useState<string[]>([])
  const [refresh, setRefresh] = useState<boolean>(true)

  const { userId } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
    }))
  )

  const { storeId } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
    }))
  )

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const onClickAddUser = async () => {
    try {
      setRefresh(false)

      if (!userRole) {
        return
      }

      if (!email || email === '' || !IsValidEmail(email)) {
        setSnackSeverity('error')
        setSnackMessage(t('settings.shared.validEmail'))
        setSnackOpen(true)
        return
      }

      const response: any = await axios.post(Http.create_user_roles, {
        user_id: userId,
        store_id: storeId,
        role: userRole,
        email: email,
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('settings.shared.addSuccessful'))
        setSnackOpen(true)
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('settings.shared.addFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setRefresh(true)
      clearData()
    }
  }

  const clearData = () => {
    setEmail('')
  }

  const init = async (userId: number, storeId: number) => {
    try {
      const response: any = await axios.get(Http.find_role, {
        params: {
          user_id: userId,
          store_id: storeId,
        },
      })

      if (response.result) {
        const roles = (response.data ?? []).map((item: any) => item.role)
        setRole(roles)
        setUserRole(roles[2] || roles[0] || '')
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  useEffect(() => {
    init(userId, storeId)
  }, [userId, storeId])

  return (
    <div className="space-y-6">
      <GuideChecklist
        guideId="settings-users"
        storeId={storeId}
        title={t('settings.users.guide.title')}
        description={t('settings.users.guide.description')}
        steps={[
          {
            id: 'roles',
            title: t('settings.users.guide.steps.roles.title'),
            description: t('settings.users.guide.steps.roles.description'),
            href: '/settings?tab=roles',
            markable: true,
          },
          {
            id: 'invite',
            title: t('settings.users.guide.steps.invite.title'),
            description: t('settings.users.guide.steps.invite.description'),
            markable: true,
          },
          {
            id: '2fa',
            title: t('settings.users.guide.steps.2fa.title'),
            description: t('settings.users.guide.steps.2fa.description'),
            href: '/account?tab=tfauthentication',
            markable: true,
          },
        ]}
      />

      <div className="space-y-2">
        <h3 className="text-xl font-semibold tracking-tight text-foreground">
          {t('settings.users.title')}
        </h3>
        <p className="text-sm text-muted-foreground">
          {t('settings.users.descriptionPrefix')}{' '}
          <Link
            href="/settings?tab=roles"
            className="text-primary underline underline-offset-4 hover:text-primary/80"
          >
            {t('settings.users.rolesLink')}
          </Link>{' '}
          {t('settings.users.descriptionSuffix')}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 max-w-3xl">
        <Input
          placeholder={t('settings.users.emailPlaceholder')}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="flex-1"
        />
        <Select value={userRole} onValueChange={(val) => setUserRole(val)}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder={t('settings.shared.selectRole')} />
          </SelectTrigger>
          <SelectContent>
            {role &&
              role.length > 0 &&
              role.map((item, index) => (
                <SelectItem value={item} key={index}>
                  {item}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>

        <Button
          onClick={onClickAddUser}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium min-w-[120px]"
        >
          {t('settings.users.addUser')}
        </Button>
      </div>

      {refresh && (
        <div className="pt-4">
          <StoreUserTable defaultRole={role} />
        </div>
      )}
    </div>
  )
}

export default Users

interface RowType {
  id: number
  rid: number
  email: string
  role: string
}

interface TableType {
  defaultRole: string[]
}

function StoreUserTable(props: TableType) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<RowType[]>([])
  const [openDialog, setOpenDialog] = useState<boolean>(false)
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null)

  const [id, setId] = useState<number>(0)
  const [email, setEmail] = useState<string>('')
  const [userRole, setUserRole] = useState<string>('')

  const { userId, network } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
      network: state.network,
    }))
  )

  const { storeId } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
    }))
  )

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const init = async (userId: number, storeId: number) => {
    try {
      const response: any = await axios.get(Http.find_user_roles, {
        params: {
          user_id: userId,
          store_id: storeId,
        },
      })

      if (response.result) {
        const rows: RowType[] = (response.data ?? []).map((item: any, index: number) => ({
          id: index + 1,
          rid: item.id,
          email: item.email,
          role: item.role,
        }))
        setRows(rows)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  useEffect(() => {
    init(userId, storeId)
  }, [userId, storeId])

  const onClickChangeRole = async () => {
    if (!id || !email || !userRole) {
      return
    }

    try {
      const response: any = await axios.put(Http.update_userrole_by_id, {
        id: id,
        role: userRole,
        email: email,
      })

      if (response.result) {
        await init(userId, storeId)

        setSnackSeverity('success')
        setSnackMessage(t('settings.shared.changeSuccessful'))
        setSnackOpen(true)
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('settings.shared.changeFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      handleDialogClose()
    }
  }

  const onClickRemove = async (id: number) => {
    try {
      const response: any = await axios.put(Http.delete_user_role_by_id, {
        id: id,
      })

      if (response.result) {
        await init(userId, storeId)

        setSnackSeverity('success')
        setSnackMessage(t('settings.shared.removedSuccessfully'))
        setSnackOpen(true)
        setPendingDeleteId(null)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const handleDialogClose = () => {
    clearData()
    setOpenDialog(false)
  }

  const clearData = () => {
    setId(0)
    setEmail('')
    setUserRole('')
  }

  return (
    <>
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('settings.shared.email')}</TableHead>
              <TableHead>{t('settings.shared.role')}</TableHead>
              <TableHead className="text-right">{t('settings.shared.actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows && rows.length > 0 ? (
              rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.email}</TableCell>
                  <TableCell>{row.role}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setId(row.rid)
                          setEmail(row.email)
                          setUserRole(row.role)
                          setOpenDialog(true)
                        }}
                      >
                        {t('settings.users.table.changeRole')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setPendingDeleteId(row.rid)}
                      >
                        {t('settings.shared.remove')}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">
                  {t('settings.shared.noRows')}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <AlertDialog
        open={pendingDeleteId !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteId(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('settings.users.table.removeTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('settings.users.table.removeDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault()
                if (pendingDeleteId !== null) onClickRemove(pendingDeleteId)
              }}
            >
              {t('settings.users.table.removeUser')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={openDialog} onOpenChange={(open) => !open && handleDialogClose()}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{t('settings.users.table.editTitle', { email })}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Label>{t('settings.users.table.newRole')}</Label>
            <Select value={userRole} onValueChange={(val) => setUserRole(val)}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t('settings.shared.selectNewRole')} />
              </SelectTrigger>
              <SelectContent>
                {props.defaultRole &&
                  props.defaultRole.length > 0 &&
                  props.defaultRole.map((item, index) => (
                    <SelectItem value={item} key={index}>
                      {item}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={handleDialogClose}>
              {t('common.cancel')}
            </Button>
            <Button
              onClick={async () => {
                await onClickChangeRole()
              }}
            >
              {t('settings.users.table.changeRole')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
