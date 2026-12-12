import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Check, X, Eye, EyeOff, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumericInput } from '@/components/ui/numeric-input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import { Alert, AlertDescription } from '@/components/ui/alert'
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

import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { EMAIL_RULE_TIGGER_DATAS, EMAIL_RULE_TRIGGER } from '@/packages/constants'
import { GuideChecklist } from '@/components/Guide/GuideChecklist'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { IsValidEmail } from '@/utils/verify'
import { useShallow } from 'zustand/react/shallow'
import { parseNumericInputOr, toNumericInputValue } from '@/utils/number'

const EMAIL_TRIGGER_I18N_KEY: Record<number, string> = {
  [EMAIL_RULE_TRIGGER.INVOICE_INVALID]: 'settings.email.triggers.invoiceInvalid',
  [EMAIL_RULE_TRIGGER.INVOICE_CREATED]: 'settings.email.triggers.invoiceCreated',
  [EMAIL_RULE_TRIGGER.INVOICE_EXPIRED]: 'settings.email.triggers.invoiceExpired',
  [EMAIL_RULE_TRIGGER.INVOICE_PROCESSING]: 'settings.email.triggers.invoiceProcessing',
  [EMAIL_RULE_TRIGGER.INVOICE_SETTLED]: 'settings.email.triggers.invoiceSettled',
  [EMAIL_RULE_TRIGGER.INVOICE_PAYMENT_SETTLED]: 'settings.email.triggers.invoicePaymentSettled',
  [EMAIL_RULE_TRIGGER.INVOICE_RECEIVED_PAYMENT]: 'settings.email.triggers.invoiceReceivedPayment',
  [EMAIL_RULE_TRIGGER.PAYMENT_REQUEST_ARCHIVED]: 'settings.email.triggers.paymentRequestArchived',
  [EMAIL_RULE_TRIGGER.PAYMENT_REQUEST_CREATED]: 'settings.email.triggers.paymentRequestCreated',
  [EMAIL_RULE_TRIGGER.PAYMENT_REQUEST_STATUS_CHANGED]:
    'settings.email.triggers.paymentRequestStatusChanged',
  [EMAIL_RULE_TRIGGER.PAYMENT_REQUEST_UPDATED]: 'settings.email.triggers.paymentRequestUpdated',
  [EMAIL_RULE_TRIGGER.PAYOUT_APPROVED]: 'settings.email.triggers.payoutApproved',
  [EMAIL_RULE_TRIGGER.PAYOUT_CREATED]: 'settings.email.triggers.payoutCreated',
  [EMAIL_RULE_TRIGGER.PAYOUT_UPDATED]: 'settings.email.triggers.payoutUpdated',
  [EMAIL_RULE_TRIGGER.PENDING_TX_BROADCAST]: 'settings.email.triggers.pendingTxBroadcast',
  [EMAIL_RULE_TRIGGER.PENDING_TX_CANCELLED]: 'settings.email.triggers.pendingTxCancelled',
  [EMAIL_RULE_TRIGGER.PENDING_TX_CREATED]: 'settings.email.triggers.pendingTxCreated',
  [EMAIL_RULE_TRIGGER.PENDING_TX_SIGNATURE]: 'settings.email.triggers.pendingTxSignature',
  [EMAIL_RULE_TRIGGER.ESCROW_HELD]: 'settings.email.triggers.escrowHeld',
  [EMAIL_RULE_TRIGGER.ESCROW_RELEASED]: 'settings.email.triggers.escrowReleased',
  [EMAIL_RULE_TRIGGER.ESCROW_REFUNDED]: 'settings.email.triggers.escrowRefunded',
}

function emailTriggerLabel(t: TFunction, triggerId: number): string {
  const key = EMAIL_TRIGGER_I18N_KEY[triggerId]
  if (key) return t(key)
  return EMAIL_RULE_TIGGER_DATAS.find((item) => item.id === triggerId)?.title ?? String(triggerId)
}

const Emails = () => {
  const { t } = useTranslation()
  const [page, setPage] = useState<number>(1)
  const [id, setId] = useState<number>(0)
  const [smtpServer, setSmtpServer] = useState<string>('')
  const [port, setPort] = useState<string>('')
  const [senderEmailAddress, setSenderEmailAddress] = useState<string>('')
  const [login, setLogin] = useState<string>('')
  const [password, setPassword] = useState<string>('')
  const [showTls, setShowTls] = useState<boolean>(false)
  const [testEmail, setTestEmail] = useState<string>('')

  const [ruleId, setRuleId] = useState<number>(0)
  const [trigger, setTrigger] = useState<number>(0)
  const [recipients, setRecipients] = useState<string>('')
  const [subject, setSubject] = useState<string>('')
  const [body, setBody] = useState<string>('')
  const [showSendToBuyer, setShowSendToBuyer] = useState<boolean>(false)
  const [showPassword, setShowPassword] = useState<boolean>(false)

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

  const clearData = () => {
    setRuleId(0)
    setTrigger(0)
    setRecipients('')
    setShowSendToBuyer(false)
    setSubject('')
    setBody('')
  }

  const onClickSaveRule = async () => {
    try {
      if (!trigger || !subject || !body) {
        setSnackSeverity('error')
        setSnackMessage(t('settings.email.completeTriggerSubjectBody'))
        setSnackOpen(true)
        return
      }
      if (!recipients.trim() && !showSendToBuyer) {
        setSnackSeverity('error')
        setSnackMessage(t('settings.email.recipientsOrBuyerRequired'))
        setSnackOpen(true)
        return
      }

      if (recipients.trim()) {
        const emails = recipients.split(',')
        for (const item of emails) {
          if (!IsValidEmail(item.trim())) {
            setSnackSeverity('error')
            setSnackMessage(t('settings.shared.validEmail'))
            setSnackOpen(true)
            return
          }
        }
      }

      if (ruleId && ruleId > 0) {
        const response: any = await axios.put(Http.update_email_rule_setting, {
          id: ruleId,
          trigger: trigger,
          recipients: recipients,
          show_send_to_buyer: showSendToBuyer ? 1 : 2,
          subject: subject,
          body: body,
        })

        if (response.result) {
          setSnackSeverity('success')
          setSnackMessage(t('settings.shared.updatedSuccessfully'))
          setSnackOpen(true)

          await init(storeId, userId)
          setPage(2)
        } else {
          setSnackSeverity('error')
          setSnackMessage(t('settings.shared.updateFailedShort'))
          setSnackOpen(true)
        }
      } else {
        const response: any = await axios.post(Http.create_email_rule_setting, {
          store_id: storeId,
          user_id: userId,
          trigger: trigger,
          recipients: recipients,
          show_send_to_buyer: showSendToBuyer ? 1 : 2,
          subject: subject,
          body: body,
        })

        if (response.result) {
          setSnackSeverity('success')
          setSnackMessage(t('settings.shared.savedSuccessfully'))
          setSnackOpen(true)

          await init(storeId, userId)
          setPage(2)
        } else {
          setSnackSeverity('error')
          setSnackMessage(t('settings.shared.saveFailed'))
          setSnackOpen(true)
        }
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const onClickTestEmail = async () => {
    try {
      if (!testEmail) {
        setSnackSeverity('error')
        setSnackMessage(t('settings.email.testEmailRequired'))
        setSnackOpen(true)
        return
      }

      if (!IsValidEmail(testEmail)) {
        setSnackSeverity('error')
        setSnackMessage(t('settings.shared.validEmail'))
        setSnackOpen(true)
        return
      }

      const response: any = await axios.post(Http.test_email_setting, {
        store_id: storeId,
        user_id: userId,
        email: testEmail,
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('settings.shared.testingSuccessful'))
        setSnackOpen(true)
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('settings.shared.testingFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const onClickSaveEmailServer = async () => {
    try {
      const portNum = parseNumericInputOr(port, 0)
      if (
        !smtpServer ||
        !portNum ||
        !senderEmailAddress ||
        !login ||
        (!(id && id > 0) && !password)
      ) {
        setSnackSeverity('error')
        setSnackMessage(
          id && id > 0
            ? t('settings.email.completeSmtpUpdate')
            : t('settings.email.completeSmtpAll')
        )
        setSnackOpen(true)
        return
      }

      if (!IsValidEmail(senderEmailAddress)) {
        setSnackSeverity('error')
        setSnackMessage(t('settings.shared.validEmail'))
        setSnackOpen(true)
        return
      }

      if (id && id > 0) {
        const response: any = await axios.put(Http.update_email_setting, {
          id: id,
          smtp_server: smtpServer,
          port: portNum,
          sender_email: senderEmailAddress,
          login: login,
          ...(password ? { password } : {}),
          show_tls: showTls ? 1 : 2,
        })

        if (response.result) {
          setSnackSeverity('success')
          setSnackMessage(t('settings.shared.updatedSuccessfully'))
          setSnackOpen(true)

          await init(storeId, userId)
        } else {
          setSnackSeverity('error')
          setSnackMessage(t('settings.shared.updateFailedShort'))
          setSnackOpen(true)
        }
      } else {
        const response: any = await axios.post(Http.create_email_setting, {
          store_id: storeId,
          user_id: userId,
          smtp_server: smtpServer,
          port: portNum,
          sender_email: senderEmailAddress,
          login: login,
          password: password,
          show_tls: showTls ? 1 : 2,
        })

        if (response.result) {
          setSnackSeverity('success')
          setSnackMessage(t('settings.shared.savedSuccessfully'))
          setSnackOpen(true)

          await init(storeId, userId)
        } else {
          setSnackSeverity('error')
          setSnackMessage(t('settings.shared.saveFailed'))
          setSnackOpen(true)
        }
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const init = async (storeId: number, userId: number) => {
    try {
      const response: any = await axios.get(Http.find_email_setting, {
        params: {
          store_id: storeId,
          user_id: userId,
        },
      })

      if (response.result) {
        setId(response.data.id)
        setLogin(response.data.login || '')
        setPassword('')
        setPort(toNumericInputValue(response.data.port ?? ''))
        setSenderEmailAddress(response.data.senderEmail || '')
        setShowTls(response.data.showTls === 1)
        setSmtpServer(response.data.smtpServer || '')
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  useEffect(() => {
    init(storeId, userId)
  }, [storeId, userId])

  return (
    <div className="space-y-8">
      <GuideChecklist
        guideId="settings-email"
        storeId={storeId}
        title={t('settings.email.guide.title')}
        description={t('settings.email.guide.description')}
        steps={[
          {
            id: 'smtp',
            title: t('settings.email.guide.steps.smtp.title'),
            description: t('settings.email.guide.steps.smtp.description'),
            done: Boolean(id),
            markable: true,
          },
          {
            id: 'test',
            title: t('settings.email.guide.steps.test.title'),
            description: t('settings.email.guide.steps.test.description'),
            done: Boolean(id),
            markable: true,
          },
          {
            id: 'rules',
            title: t('settings.email.guide.steps.rules.title'),
            description: t('settings.email.guide.steps.rules.description'),
            markable: true,
          },
        ]}
      />

      {page === 1 && (
        <div className="space-y-8">
          <div className="space-y-4 max-w-xl">
            <h3 className="text-xl font-semibold tracking-tight text-foreground">
              {t('settings.email.serverTitle')}
            </h3>

            <div className="space-y-2">
              <Label htmlFor="smtp-server">{t('settings.email.smtpServer')}</Label>
              <Input
                id="smtp-server"
                value={smtpServer}
                onChange={(e) => setSmtpServer(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="port">{t('settings.email.port')}</Label>
              <NumericInput
                id="port"
                value={port}
                onValueChange={setPort}
                maxDecimals={0}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="sender-email">{t('settings.email.senderEmail')}</Label>
              <Input
                id="sender-email"
                type="email"
                value={senderEmailAddress}
                onChange={(e) => setSenderEmailAddress(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="login">{t('settings.email.login')}</Label>
              <Input id="login" value={login} onChange={(e) => setLogin(e.target.value)} />
              <p className="text-xs text-muted-foreground">{t('settings.email.loginHint')}</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">{t('settings.email.password')}</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={id ? t('settings.email.passwordKeepPlaceholder') : undefined}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3 py-2 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="flex items-center space-x-3 pt-2">
              <Switch id="tls" checked={showTls} onCheckedChange={setShowTls} />
              <Label htmlFor="tls" className="cursor-pointer">
                {t('settings.email.tls')}
              </Label>
            </div>

            <div className="pt-2">
              <Button
                size="lg"
                onClick={onClickSaveEmailServer}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
              >
                {t('common.save')}
              </Button>
            </div>
          </div>

          <div className="space-y-4 max-w-xl pt-4 border-t">
            <h3 className="text-xl font-semibold tracking-tight text-foreground">
              {t('settings.email.testingTitle')}
            </h3>

            <div className="space-y-2">
              <Label htmlFor="test-email">{t('settings.email.testEmailLabel')}</Label>
              <Input
                id="test-email"
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
              />
            </div>

            <div className="pt-2">
              <Button size="lg" onClick={onClickTestEmail}>
                {t('settings.email.sendTestEmail')}
              </Button>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t">
            <h3 className="text-xl font-semibold tracking-tight text-foreground">
              {t('settings.email.rulesSectionTitle')}
            </h3>
            <p className="text-sm text-muted-foreground">
              <button
                type="button"
                className="text-primary underline hover:opacity-80"
                onClick={() => setPage(2)}
              >
                {t('settings.email.rulesLink')}
              </button>{' '}
              {t('settings.email.rulesIntro')}
            </p>
            <Button size="lg" onClick={() => setPage(2)}>
              {t('settings.shared.configure')}
            </Button>
          </div>
        </div>
      )}

      {page === 2 && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold tracking-tight text-foreground">
              {t('settings.email.rulesPageTitle')}
            </h3>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setPage(1)}>
                {t('settings.shared.back')}
              </Button>
              <Button
                onClick={() => setPage(3)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
              >
                {t('settings.email.createEmailRule')}
              </Button>
            </div>
          </div>

          {!id && (
            <Alert className="border-amber-300 bg-amber-50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <AlertDescription className="text-sm">
                {t('settings.email.smtpRequiredAlert')}{' '}
                <button
                  onClick={() => setPage(1)}
                  className="font-semibold underline hover:opacity-80"
                >
                  {t('settings.email.configureStoreEmail')}
                </button>
              </AlertDescription>
            </Alert>
          )}

          <p className="text-sm text-muted-foreground">{t('settings.email.rulesListIntro')}</p>

          <div className="pt-2">
            <EmailRuleTable
              setRuleId={setRuleId}
              setTrigger={setTrigger}
              setRecipients={setRecipients}
              setSubject={setSubject}
              setBody={setBody}
              setShowSendToBuyer={setShowSendToBuyer}
              setPage={setPage}
            />
          </div>
        </div>
      )}

      {page === 3 && (
        <div className="space-y-6 max-w-2xl">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold tracking-tight text-foreground">
              {t('settings.email.createRuleTitle')}
            </h3>
            <Button
              variant="outline"
              onClick={() => {
                setPage(2)
                clearData()
              }}
            >
              {t('common.cancel')}
            </Button>
          </div>

          <div className="space-y-2">
            <Label>{t('settings.email.triggerRequired')}</Label>
            <Select
              value={trigger > 0 ? String(trigger) : ''}
              onValueChange={(val) => setTrigger(Number(val))}
            >
              <SelectTrigger>
                <SelectValue placeholder={t('settings.shared.selectEventTrigger')} />
              </SelectTrigger>
              <SelectContent>
                {EMAIL_RULE_TIGGER_DATAS &&
                  EMAIL_RULE_TIGGER_DATAS.length > 0 &&
                  EMAIL_RULE_TIGGER_DATAS.map((item, index) => (
                    <SelectItem value={String(item.id)} key={index}>
                      {emailTriggerLabel(t, item.id)}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{t('settings.email.triggerHint')}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="recipients">{t('settings.email.recipients')}</Label>
            <Input
              id="recipients"
              value={recipients}
              onChange={(e) => setRecipients(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t('settings.email.recipientsHint')}</p>
          </div>

          <div className="flex items-center space-x-3 pt-1">
            <Checkbox
              id="send-buyer"
              checked={showSendToBuyer}
              onCheckedChange={(checked) => setShowSendToBuyer(!!checked)}
            />
            <Label htmlFor="send-buyer" className="cursor-pointer">
              {t('settings.email.sendToBuyer')}
            </Label>
          </div>

          <div className="space-y-2">
            <Label htmlFor="subject">{t('settings.email.subjectRequired')}</Label>
            <Input id="subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
            <p className="text-xs text-muted-foreground">{t('settings.email.subjectPlaceholdersHint')}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="body">{t('settings.email.bodyRequired')}</Label>
            <Textarea id="body" rows={10} value={body} onChange={(e) => setBody(e.target.value)} />
          </div>

          <div className="pt-2">
            <Button
              size="lg"
              onClick={onClickSaveRule}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-8"
            >
              {t('common.save')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export default Emails

interface RowType {
  id: number
  rid: number
  triggerid: number
  to: string
  subject: string
  body: string
  showSendToBuyer: boolean
}

interface TableType {
  setRuleId: (value: number) => void
  setTrigger: (value: number) => void
  setRecipients: (value: string) => void
  setSubject: (value: string) => void
  setBody: (value: string) => void
  setShowSendToBuyer: (value: boolean) => void
  setPage: (value: number) => void
}

function EmailRuleTable(props: TableType) {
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
      const response: any = await axios.get(Http.find_email_rule_setting, {
        params: {
          user_id: userId,
          store_id: storeId,
        },
      })

      if (response.result) {
        const rows: RowType[] = (response.data ?? []).map((item: any, index: number) => ({
          id: index + 1,
          rid: item.id,
          triggerid: Number(item.trigger),
          to: item.recipients,
          subject: item.subject,
          body: item.body,
          showSendToBuyer: item.showSendToBuyer === 1,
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

  const onClickDelete = async (id: number) => {
    try {
      const response: any = await axios.put(Http.delete_email_rule_setting_by_id, {
        id: id,
      })

      if (response.result) {
        await init(userId, storeId)

        setSnackSeverity('success')
        setSnackMessage(t('settings.shared.deletedSuccessfully'))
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

  return (
    <div className="rounded-md border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('settings.shared.trigger')}</TableHead>
            <TableHead>{t('settings.email.table.customerEmail')}</TableHead>
            <TableHead>{t('settings.email.table.to')}</TableHead>
            <TableHead>{t('settings.shared.subject')}</TableHead>
            <TableHead className="text-right">{t('settings.shared.actions')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows && rows.length > 0 ? (
            rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">
                  {emailTriggerLabel(t, row.triggerid)}
                </TableCell>
                <TableCell>
                  {row.showSendToBuyer ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <X className="h-4 w-4 text-destructive" />
                  )}
                </TableCell>
                <TableCell>
                  {row.to &&
                    row.to?.split(',').length > 0 &&
                    row.to?.split(',').map((item, index) => (
                      <div key={index} className="text-sm">
                        {item.trim()}
                      </div>
                    ))}
                </TableCell>
                <TableCell>{row.subject}</TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        props.setRuleId(row.rid)
                        props.setTrigger(row.triggerid)
                        props.setRecipients(row.to)
                        props.setSubject(row.subject)
                        props.setBody(row.body)
                        props.setShowSendToBuyer(row.showSendToBuyer)
                        props.setPage(3)
                      }}
                      className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                    >
                      {t('settings.shared.edit')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setPendingDeleteId(row.rid)}
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    >
                      {t('settings.shared.delete')}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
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
            <AlertDialogTitle>{t('settings.email.table.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('settings.email.table.deleteDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault()
                if (pendingDeleteId !== null) onClickDelete(pendingDeleteId)
              }}
            >
              {t('settings.email.table.deleteRule')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
