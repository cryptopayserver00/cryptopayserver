import { useEffect, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import Link from 'next/link'
import { Key, Plus, ArrowLeft, Trash2, Copy, Check } from 'lucide-react'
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
import { SectionHeader } from '@/components/Common/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { APIKEYPERMISSIONS, APIKEYPERMISSION } from '@/packages/constants'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'
import { GuideChecklist } from '@/components/Guide/GuideChecklist'

const ApiKey = () => {
  const { t } = useTranslation()
  const [page, setPage] = useState<number>(1)
  const [label, setLabel] = useState<string>('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [permissions, setPermissions] = useState<APIKEYPERMISSION[]>(APIKEYPERMISSIONS)
  const [createdApiKey, setCreatedApiKey] = useState<string>('')
  const [copiedCreated, setCopiedCreated] = useState(false)

  const { userId } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
    }))
  )

  const { storeId, isStore } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
      isStore: state.isStore,
    }))
  )

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  if (!isStore) {
    return <div className="py-20 text-center">{t('account.noStore')}</div>
  }

  const onClickGenerateAPIKEY = async () => {
    try {
      if (!label || !permissions || permissions.length === 0) {
        return
      }

      const ids = permissions.filter((item) => item.status).map((item) => item.id)

      if (ids.length === 0) {
        setSnackSeverity('error')
        setSnackMessage(t('account.apiKeys.needOnePermission'))
        setSnackOpen(true)
        return
      }

      const { promptAccountPassword } = await import('@/utils/wallet-password')
      const accountPassword = await promptAccountPassword(t('account.apiKeys.promptCreatePassword'))
      if (accountPassword === null) return

      setIsGenerating(true)

      const response: any = await axios.post(Http.create_apikey_setting, {
        user_id: userId,
        store_id: storeId,
        label: label,
        permissions: ids.join(','),
        account_password: accountPassword,
      })

      if (response.result) {
        setCreatedApiKey(response.data?.apiKey || '')
        setCopiedCreated(false)
        setSnackSeverity('success')
        setSnackMessage(t('account.apiKeys.createdMessage'))
        setSnackOpen(true)

        clearData()
        setPage(1)
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('common.saveFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setIsGenerating(false)
    }
  }

  const clearData = () => {
    setLabel('')
    setPermissions(() =>
      APIKEYPERMISSIONS.map((item) => ({
        ...item,
        status: false,
      }))
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {page === 1 && (
        <>
          <SectionHeader
            title={t('account.apiKeys.title')}
            description={t('account.apiKeys.description')}
            actions={
              <Button onClick={() => setPage(2)} className="gap-2">
                <Plus className="h-4 w-4" />
                {t('account.apiKeys.generateKey')}
              </Button>
            }
          />

          <GuideChecklist
            guideId="account-apikeys"
            storeId={storeId}
            compact
            title={t('account.apiKeys.guideTitle')}
            description={t('account.apiKeys.guideDescription')}
            steps={[
              {
                id: 'label',
                title: t('account.apiKeys.guideLabel'),
                description: t('account.apiKeys.guideLabelDesc'),
                markable: true,
              },
              {
                id: 'store',
                title: t('account.apiKeys.guideStore'),
                description: t('account.apiKeys.guideStoreDesc'),
                markable: true,
              },
              {
                id: 'use',
                title: t('account.apiKeys.guideUse'),
                description: t('account.apiKeys.guideUseDesc'),
                href: 'https://docs.cryptopayserver.space/integrations/custom-integration',
                markable: true,
              },
              {
                id: 'revoke',
                title: t('account.apiKeys.guideRevoke'),
                description: t('account.apiKeys.guideRevokeDesc'),
                markable: true,
              },
            ]}
          />

          {createdApiKey ? (
            <Card className="border-amber-200 bg-amber-50">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{t('account.apiKeys.copyNowTitle')}</CardTitle>
                <CardDescription>{t('account.apiKeys.copyNowDesc')}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <code className="flex-1 break-all rounded-md bg-white px-3 py-2 text-sm border">
                  {createdApiKey}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  className="gap-2 shrink-0"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(createdApiKey)
                      setCopiedCreated(true)
                    } catch {
                      setSnackSeverity('error')
                      setSnackMessage(t('common.copyFailedShort'))
                      setSnackOpen(true)
                    }
                  }}
                >
                  {copiedCreated ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiedCreated ? t('common.copied') : t('common.copy')}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setCreatedApiKey('')}>
                  {t('account.apiKeys.dismiss')}
                </Button>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground leading-relaxed">
                <Trans
                  i18nKey="account.apiKeys.greenfieldIntro"
                  components={{
                    greenfield: (
                      <Link
                        href="https://docs.cryptopayserver.space"
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      />
                    ),
                    examples: (
                      <Link
                        href="https://docs.cryptopayserver.space"
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      />
                    ),
                    authDocs: (
                      <Link
                        href="https://docs.cryptopayserver.space"
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      />
                    ),
                  }}
                />
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed mt-3">
                {t('account.apiKeys.agentHint')}
              </p>
            </CardContent>
          </Card>

          <AccountApiKeyTable />
        </>
      )}

      {page === 2 && (
        <>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">
                {t('account.apiKeys.generatePageTitle')}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                {t('account.apiKeys.generatePageDesc')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  clearData()
                  setPage(1)
                }}
                className="gap-2"
              >
                <ArrowLeft className="h-4 w-4" />
                {t('common.back')}
              </Button>
              <Button onClick={onClickGenerateAPIKEY} disabled={isGenerating} className="gap-2">
                <Key className="h-4 w-4" />
                {isGenerating ? t('common.generating') : t('account.apiKeys.generateApiKey')}
              </Button>
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t('account.apiKeys.keyDetails')}</CardTitle>
              <CardDescription>{t('account.apiKeys.keyDetailsDesc')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="label">{t('account.apiKeys.label')}</Label>
                <Input
                  id="label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder={t('account.apiKeys.labelPlaceholder')}
                />
              </div>

              <Separator />

              <div className="space-y-3">
                <Label>{t('account.apiKeys.permissions')}</Label>
                <p className="text-sm text-muted-foreground">{t('account.apiKeys.permissionsHint')}</p>

                <div className="space-y-3 pt-1">
                  {permissions.map((item, index) => (
                    <div
                      key={item.id ?? index}
                      className="flex items-start gap-3 rounded-lg border p-4 transition-colors hover:bg-muted/40"
                    >
                      <Checkbox
                        id={`perm-${index}`}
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
                            htmlFor={`perm-${index}`}
                            className="text-sm font-medium cursor-pointer"
                          >
                            {item.title}
                          </label>
                          <Badge variant="secondary" className="text-xs font-normal">
                            {item.tag}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">{item.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

export default ApiKey

interface RowType {
  id: number
  label: string
  key: string
  permissions: string[]
}

function AccountApiKeyTable() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<RowType[]>([])
  const [copiedId, setCopiedId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)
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
      const response: any = await axios.get(Http.find_apikey_setting, {
        params: {
          user_id: userId,
          store_id: storeId,
        },
      })

      if (response.result) {
        const rows: RowType[] = (response.data ?? []).map((item: any) => {
          const permissions = item.permissions
            ? item.permissions
                .split(',')
                .filter(Boolean) // 过滤空字符串
                .map((i: string) => APIKEYPERMISSIONS.find((p) => p.id === parseInt(i, 10))?.tag)
                .filter(Boolean) // 过滤无效权限
            : []

          return {
            id: item.id,
            label: item.label,
            key: item.apiKey,
            permissions,
          }
        })
        setRows(rows)
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('common.loadFailed'))
        setSnackOpen(true)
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

  const onClickDelete = async (id: number) => {
    try {
      setDeletingId(id)
      const response: any = await axios.put(Http.delete_apikey_setting_by_id, {
        id: id,
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('common.deletedSuccessfully'))
        setSnackOpen(true)
        await init(userId, storeId)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setDeletingId(null)
    }
  }

  const copyToClipboard = async (text: string, id: number) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 2000)
    } catch {
      setSnackSeverity('error')
      setSnackMessage(t('common.copyFailed'))
      setSnackOpen(true)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('account.apiKeys.yourKeys')}</CardTitle>
        <CardDescription>
          {rows.length > 0
            ? t('account.apiKeys.keysCount', { count: rows.length })
            : t('account.apiKeys.noKeysYet')}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[180px]">{t('account.apiKeys.label')}</TableHead>
              <TableHead>{t('account.apiKeys.key')}</TableHead>
              <TableHead>{t('account.apiKeys.permissions')}</TableHead>
              <TableHead className="text-right w-[100px]">{t('account.apiKeys.actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows && rows.length > 0 ? (
              rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.label}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2 max-w-xs">
                      <code className="truncate text-xs bg-muted px-2 py-1 rounded font-mono">
                        {row.key}
                      </code>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0"
                        aria-label={t('account.apiKeys.copyApiKeyAria')}
                        onClick={() => copyToClipboard(row.key, row.id)}
                      >
                        {copiedId === row.id ? (
                          <Check className="h-3.5 w-3.5 text-green-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      {row.permissions?.map((perm, idx) => (
                        <Badge key={idx} variant="secondary" className="text-xs">
                          {perm}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10 gap-1.5"
                      disabled={deletingId === row.id}
                      onClick={() => setPendingDeleteId(row.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {deletingId === row.id ? t('common.deleting') : t('common.delete')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={4} className="h-32 text-center">
                  <div className="flex flex-col items-center gap-2 text-muted-foreground">
                    <Key className="h-8 w-8 opacity-40" />
                    <p className="text-sm">{t('account.apiKeys.noKeysFound')}</p>
                    <p className="text-xs">{t('account.apiKeys.noKeysFoundHint')}</p>
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>

      <AlertDialog
        open={pendingDeleteId !== null}
        onOpenChange={(open) => {
          if (!open && deletingId === null) setPendingDeleteId(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('account.apiKeys.revokeTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('account.apiKeys.revokeDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingId !== null}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={deletingId !== null}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault()
                if (pendingDeleteId !== null) {
                  onClickDelete(pendingDeleteId).finally(() => setPendingDeleteId(null))
                }
              }}
            >
              {deletingId !== null ? t('common.deleting') : t('account.apiKeys.revokeKey')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
