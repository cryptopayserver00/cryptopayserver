import { useEffect, useState } from 'react'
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
        setSnackMessage('Please enter a valid email')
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
        setSnackMessage('Add successful!')
        setSnackOpen(true)
      } else {
        setSnackSeverity('error')
        setSnackMessage('Add failed!')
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
        title="Team access guide"
        description="Invitees must already have a CPS account with that email."
        steps={[
          {
            id: 'roles',
            title: 'Review Roles permissions',
            description: 'Owner / Manager / Employee / Guest or a custom role.',
            href: '/settings?tab=roles',
            markable: true,
          },
          {
            id: 'invite',
            title: 'Invite by email with the least privilege needed',
            description: 'They get a Team invite in-app notification when enabled.',
            markable: true,
          },
          {
            id: '2fa',
            title: 'Ask signers to enable 2FA',
            description: 'Anyone who can approve payouts or broadcast should harden login.',
            href: '/account?tab=tfauthentication',
            markable: true,
          },
        ]}
      />

      <div className="space-y-2">
        <h3 className="text-xl font-semibold tracking-tight text-foreground">Store Users</h3>
        <p className="text-sm text-muted-foreground">
          Give other registered CryptoPay Server users access to your store. See the{' '}
          <Link
            href="/settings?tab=roles"
            className="text-primary underline underline-offset-4 hover:text-primary/80"
          >
            roles
          </Link>{' '}
          for granted permissions.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 max-w-3xl">
        <Input
          placeholder="user@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="flex-1"
        />
        <Select value={userRole} onValueChange={(val) => setUserRole(val)}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Select role" />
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
          Add User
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
        setSnackMessage('Change successful!')
        setSnackOpen(true)
      } else {
        setSnackSeverity('error')
        setSnackMessage('Change failed!')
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
        setSnackMessage('Removed successfully!')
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
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="text-right">Actions</TableHead>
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
                        Change Role
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setPendingDeleteId(row.rid)}
                      >
                        Remove
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">
                  No rows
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
            <AlertDialogTitle>Remove store user?</AlertDialogTitle>
            <AlertDialogDescription>
              This user will lose access to the store until invited again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault()
                if (pendingDeleteId !== null) onClickRemove(pendingDeleteId)
              }}
            >
              Remove user
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={openDialog} onOpenChange={(open) => !open && handleDialogClose()}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Edit {email}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Label>New role</Label>
            <Select value={userRole} onValueChange={(val) => setUserRole(val)}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select new role" />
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
              Cancel
            </Button>
            <Button
              onClick={async () => {
                await onClickChangeRole()
              }}
            >
              Change Role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
