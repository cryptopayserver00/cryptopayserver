import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, X } from 'lucide-react'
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
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ROLEPERMISSION, ROLEPERMISSIONS, USER_ROLE } from '@/packages/constants'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'

export const Roles = () => {
  const { t } = useTranslation()
  const [page, setPage] = useState<number>(1)

  const [id, setId] = useState<number>(0)
  const [role, setRole] = useState<string>('')
  const [permissions, setPermissions] = useState<ROLEPERMISSION[]>(ROLEPERMISSIONS)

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

  const onClickSave = async () => {
    if (id && id > 0) {
      try {
        if (!permissions || permissions.length === 0) {
          return
        }

        const ids = permissions.filter((item) => item.status).map((item) => item.id)

        if (ids.length === 0) {
          setSnackSeverity('error')
          setSnackMessage(t('settings.roles.atLeastOnePermission'))
          setSnackOpen(true)
          return
        }

        const response: any = await axios.put(Http.update_role_by_id, {
          id: id,
          role: role,
          permissions: ids.join(','),
        })

        if (response.result) {
          setSnackSeverity('success')
          setSnackMessage(t('settings.shared.savedSuccessfully'))
          setSnackOpen(true)

          setPage(1)
        } else {
          setSnackSeverity('error')
          setSnackMessage(t('settings.shared.saveFailed'))
          setSnackOpen(true)
        }
      } catch (e) {
        setSnackSeverity('error')
        setSnackMessage(getApiErrorMessage(e))
        setSnackOpen(true)
        console.error(e)
      } finally {
        clearData()
      }
    } else {
      try {
        if (!permissions || permissions.length === 0) {
          return
        }

        const ids = permissions.filter((item) => item.status).map((item) => item.id)

        if (ids.length === 0) {
          setSnackSeverity('error')
          setSnackMessage(t('settings.roles.atLeastOnePermission'))
          setSnackOpen(true)
          return
        }

        const response: any = await axios.post(Http.create_role, {
          user_id: userId,
          store_id: storeId,
          role: role,
          permissions: ids.join(','),
        })

        if (response.result) {
          setSnackSeverity('success')
          setSnackMessage(t('settings.shared.savedSuccessfully'))
          setSnackOpen(true)

          setPage(1)
        } else {
          setSnackSeverity('error')
          setSnackMessage(t('settings.shared.saveFailed'))
          setSnackOpen(true)
        }
      } catch (e) {
        setSnackSeverity('error')
        setSnackMessage(getApiErrorMessage(e))
        setSnackOpen(true)
        console.error(e)
      } finally {
        clearData()
      }
    }
  }

  const clearData = () => {
    setId(0)
    setRole('')
    setPermissions(() =>
      ROLEPERMISSIONS.map((item) => ({
        ...item,
        status: false,
      }))
    )
  }

  const editPermissions = async (id: number, role: string, permissionids: number[]) => {
    setId(id)
    setRole(role)

    if (permissionids.length > 0) {
      const newPermissions = ROLEPERMISSIONS.map((item) => ({
        ...item,
        status: permissionids.includes(Number(item.id)),
      }))
      setPermissions(newPermissions)
    }

    setPage(2)
  }

  return (
    <div className="space-y-6">
      {page === 1 && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold tracking-tight text-foreground">
              {t('settings.roles.title')}
            </h3>
            <Button
              size="lg"
              onClick={() => {
                setPage(2)
              }}
            >
              {t('settings.roles.addRoles')}
            </Button>
          </div>
          <div>
            <StoreRoles editPermissions={editPermissions} />
          </div>
        </div>
      )}

      {page === 2 && (
        <div className="space-y-6 max-w-2xl">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold tracking-tight text-foreground">
              {t('settings.roles.createRole')}
            </h3>

            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="lg"
                onClick={() => {
                  clearData()
                  setPage(1)
                }}
              >
                {t('settings.shared.return')}
              </Button>
              <Button
                size="lg"
                onClick={async () => {
                  await onClickSave()
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
              >
                {t('common.save')}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="role-name">{t('settings.roles.roleName')}</Label>
            <Input
              id="role-name"
              className="max-w-md"
              value={role}
              onChange={(e) => {
                setRole(e.target.value)
              }}
            />
          </div>

          <div className="space-y-3 pt-2">
            <Label className="text-base font-medium">{t('settings.roles.permissionsLabel')}</Label>
            <div className="space-y-3">
              {permissions &&
                permissions.length > 0 &&
                permissions.map((item, index) => (
                  <Card key={index} className="border shadow-none">
                    <CardContent className="p-4">
                      <div className="flex items-start space-x-3">
                        <Checkbox
                          id={`perm-${item.id}`}
                          checked={item.status}
                          onCheckedChange={() => {
                            const newPermissions = [...permissions]
                            newPermissions[index].status = !newPermissions[index].status
                            setPermissions(newPermissions)
                          }}
                          className="mt-0.5"
                        />
                        <div className="space-y-1 leading-none">
                          <div className="flex items-center gap-2">
                            <label
                              htmlFor={`perm-${item.id}`}
                              className="text-sm font-semibold cursor-pointer text-foreground"
                            >
                              {t(`settings.roles.permissionItems.${index}.title`)}
                            </label>
                            <span className="text-xs text-muted-foreground">{item.tag}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {t(`settings.roles.permissionItems.${index}.description`)}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Roles

interface RowType {
  id: number
  rid: number
  role: string
  permissionids: number[]
  permissions: string[]
  inUse: boolean
}

interface TableType {
  editPermissions: (id: number, role: string, permissionids: number[]) => void
}

function StoreRoles(props: TableType) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<RowType[]>([])
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null)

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

  const init = async (userId: number, storeId: number) => {
    try {
      const response: any = await axios.get(Http.find_role, {
        params: {
          user_id: userId,
          store_id: storeId,
        },
      })

      if (response.result) {
        const rows: RowType[] = (response.data ?? []).map((item: any, index: number) => {
          const roleIds = item.permissions
            ? item.permissions.split(',').filter(Boolean).map(Number)
            : []

          return {
            id: index + 1,
            rid: item.id,
            role: item.role,
            permissionids: roleIds,
            permissions: roleIds.map((id: number) => ROLEPERMISSIONS[id - 1]?.title ?? ''),
            inUse: true,
          }
        })

        setRows(rows)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const onClickRemove = async (id: number) => {
    try {
      const response: any = await axios.put(Http.delete_role_by_id, {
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

  useEffect(() => {
    init(userId, storeId)
  }, [userId, storeId])

  return (
    <div className="rounded-md border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('settings.shared.role')}</TableHead>
            <TableHead>{t('settings.shared.permissions')}</TableHead>
            <TableHead>{t('settings.shared.inUse')}</TableHead>
            <TableHead className="text-right">{t('settings.shared.actions')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows && rows.length > 0 ? (
            rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.role}</TableCell>
                <TableCell>
                  <div className="space-y-0.5">
                    {row.permissionids.map((permId: number, index: number) => (
                      <p key={index} className="text-sm">
                        {t(`settings.roles.permissionItems.${permId - 1}.title`)}
                      </p>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  {row.inUse ? (
                    <Check className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <X className="h-5 w-5 text-destructive" />
                  )}
                </TableCell>
                <TableCell className="text-right w-[200px]">
                  {!Object.values(USER_ROLE).includes(row.role) && (
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          props.editPermissions(row.rid, row.role, row.permissionids)
                        }}
                      >
                        {t('settings.shared.edit')}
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
                  )}
                </TableCell>
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                {t('settings.shared.noRows')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      <AlertDialog
        open={pendingDeleteId !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteId(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('settings.roles.table.removeTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('settings.roles.table.removeDescription')}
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
              {t('settings.roles.table.removeRole')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
