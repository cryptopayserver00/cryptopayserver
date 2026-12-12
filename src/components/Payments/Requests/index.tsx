import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Plus, Search } from 'lucide-react'
import dayjs from 'dayjs'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumericInput } from '@/components/ui/numeric-input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PageHeader, PageShell } from '@/components/Layout/PageHeader'

import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { CURRENCY, PAYMENT_REQUEST_STATUS, REQUEST_CUSTOMER_DATA } from '@/packages/constants'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import PaymentRequestDataGrid from '@/components/DataList/PaymentRequestDataGrid'
import { IsValidEmail } from '@/utils/verify'
import { parseNumericInput } from '@/utils/number'
import { useShallow } from 'zustand/react/shallow'
import { tPaymentLabel } from '@/utils/payments-i18n'

const formatForDateTimeInput = (date?: Date | dayjs.Dayjs) => {
  if (!date) return ''
  return dayjs(date).format('YYYY-MM-DDTHH:mm')
}

const Requests = () => {
  const { t } = useTranslation()
  const [openCreateRequest, setOpenCreateRequest] = useState<boolean>(false)

  const [title, setTitle] = useState<string>('')
  const [amount, setAmount] = useState<string>('')
  const [currency, setCurrency] = useState<string>('')
  const [showAllowCustomAmount, setShowAllowCustomAmount] = useState<boolean>(false)
  const [expirationDateStr, setExpirationDateStr] = useState<string>(
    formatForDateTimeInput(dayjs().add(7, 'day'))
  )
  const [email, setEmail] = useState<string>('')
  const [requestCustomerData, setRequestCustomerData] = useState<string>(REQUEST_CUSTOMER_DATA[0])
  const [memo, setMemo] = useState<string>('')
  const [paymentRequestStatus, setPaymentRequestStatus] = useState<string>(
    PAYMENT_REQUEST_STATUS.AllStatus
  )
  const [search, setSearch] = useState<string>('')

  const [showTitleAlert, setShowTitleAlert] = useState<boolean>(false)
  const [showAmountAlert, setShowAmountAlert] = useState<boolean>(false)
  const [showExpiredAlert, setShowExpiredAlert] = useState<boolean>(false)

  const { userId, network } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
      network: state.network,
    }))
  )

  const { storeId, storeCurrency } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
      storeCurrency: state.storeCurrency,
    }))
  )

  const defaultCurrency =
    storeCurrency && (CURRENCY as readonly string[]).includes(storeCurrency)
      ? storeCurrency
      : CURRENCY[0]

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  useEffect(() => {
    setCurrency((prev) => prev || defaultCurrency)
  }, [defaultCurrency])

  const clearData = () => {
    setTitle('')
    setAmount('')
    setCurrency(defaultCurrency)
    setShowAllowCustomAmount(false)
    setExpirationDateStr(formatForDateTimeInput(dayjs().add(7, 'day')))
    setEmail('')
    setRequestCustomerData(REQUEST_CUSTOMER_DATA[0])
    setMemo('')
    setShowTitleAlert(false)
    setShowAmountAlert(false)
    setShowExpiredAlert(false)
  }

  const checkTitle = (): boolean => {
    if (title && title.trim() !== '') {
      setShowTitleAlert(false)
      return true
    }
    setShowTitleAlert(true)
    return false
  }

  const amountNumber = parseNumericInput(amount)

  const checkAmount = (): boolean => {
    if (amountNumber != null && amountNumber > 0) {
      setShowAmountAlert(false)
      return true
    }
    setShowAmountAlert(true)
    return false
  }

  const checkExpirationDate = (): boolean => {
    if (expirationDateStr) {
      const expire = new Date(expirationDateStr).getTime()
      if (expire <= new Date().getTime()) {
        setShowExpiredAlert(true)
        return false
      }
    } else {
      setShowExpiredAlert(true)
      return false
    }
    setShowExpiredAlert(false)
    return true
  }

  const onClickCreate = async () => {
    try {
      if (!CURRENCY.includes(currency)) {
        setSnackSeverity('error')
        setSnackMessage('Please select a valid currency')
        setSnackOpen(true)
        return
      }

      if (!checkTitle()) {
        return
      }

      if (!checkAmount()) {
        return
      }

      if (!checkExpirationDate()) {
        return
      }

      let expire = 0
      if (expirationDateStr) {
        expire = new Date(expirationDateStr).getTime()
      }

      if (!IsValidEmail(email)) {
        setSnackSeverity('error')
        setSnackMessage('Please enter a valid email')
        setSnackOpen(true)
        return
      }

      const response: any = await axios.post(Http.create_payment_request, {
        user_id: userId,
        store_id: storeId,
        network: network === 'mainnet' ? 1 : 2,
        title: title,
        amount: amountNumber,
        currency: currency,
        show_allow_custom_amount: showAllowCustomAmount ? 1 : 2,
        expiration_date: expire,
        email: email,
        request_customer_data: requestCustomerData,
        memo: memo,
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage('Successful create!')
        setSnackOpen(true)

        clearData()
        setOpenCreateRequest(false)
      } else {
        setSnackSeverity('error')
        setSnackMessage('Something went wrong. Please try again.')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  return (
    <PageShell>
      {openCreateRequest ? (
        <div className="space-y-6">
          <PageHeader
            title={t('payments.requests.createTitle')}
            description={t('payments.requests.createDescription')}
            actions={
              <>
                <Button variant="outline" onClick={() => setOpenCreateRequest(false)}>
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  {t('common.back')}
                </Button>
                <Button onClick={onClickCreate}>{t('common.create')}</Button>
              </>
            }
          />

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-semibold">Payment Request Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <Label className="flex items-center gap-0.5">
                  Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value)
                    if (showTitleAlert && e.target.value) setShowTitleAlert(false)
                  }}
                  placeholder="Enter request title"
                />
                {showTitleAlert && (
                  <p className="text-xs text-destructive font-medium mt-1">
                    The Title field is required.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label className="flex items-center gap-0.5">
                    Amount <span className="text-destructive">*</span>
                  </Label>
                  <NumericInput
                    value={amount}
                    onValueChange={(next) => {
                      setAmount(next)
                      const n = parseNumericInput(next)
                      if (showAmountAlert && n != null && n > 0) setShowAmountAlert(false)
                    }}
                    maxDecimals={2}
                    placeholder="0.00"
                  />
                  {showAmountAlert && (
                    <p className="text-xs text-destructive font-medium mt-1">
                      Please provide an amount greater than 0
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-0.5">
                    Currency <span className="text-destructive">*</span>
                  </Label>
                  <Select value={currency} onValueChange={(val) => setCurrency(val)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CURRENCY &&
                        CURRENCY.length > 0 &&
                        CURRENCY.map((item, index) => (
                          <SelectItem key={index} value={item}>
                            {item}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center space-x-3 pt-2">
                <Switch
                  id="allow-custom-amount"
                  checked={showAllowCustomAmount}
                  onCheckedChange={(checked) => setShowAllowCustomAmount(checked)}
                />
                <Label htmlFor="allow-custom-amount" className="cursor-pointer font-normal text-sm">
                  Allow payee to create invoices with custom amounts
                </Label>
              </div>

              <div className="space-y-2 max-w-sm">
                <Label className="flex items-center gap-0.5">
                  Expiration Date <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="datetime-local"
                  value={expirationDateStr}
                  onChange={(e) => {
                    setExpirationDateStr(e.target.value)
                    if (showExpiredAlert) setShowExpiredAlert(false)
                  }}
                />
                {showExpiredAlert && (
                  <p className="text-xs text-destructive font-medium mt-1">
                    Expired time is incorrect
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-0.5">
                  Email <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="recipient@example.com"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  This will send notification mails to the recipient, as configured by the{' '}
                  <Link
                    href="/settings?tab=emails"
                    className="text-primary underline hover:text-primary/80"
                  >
                    email rules.
                  </Link>
                </p>
              </div>

              <div className="space-y-2 max-w-sm">
                <Label>Request customer data on checkout</Label>
                <Select
                  value={requestCustomerData}
                  onValueChange={(val) => setRequestCustomerData(val)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REQUEST_CUSTOMER_DATA &&
                      REQUEST_CUSTOMER_DATA.length > 0 &&
                      REQUEST_CUSTOMER_DATA.map((item, index) => (
                        <SelectItem key={index} value={item}>
                          {item}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Memo</Label>
                <Textarea
                  rows={6}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="Add memo or internal notes..."
                />
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          <PageHeader
            title={t('payments.requests.title')}
            description={t('payments.requests.description')}
            actions={
              <Button onClick={() => setOpenCreateRequest(true)} className="gap-1.5">
                <Plus className="h-4 w-4" />
                {t('payments.requests.createRequest')}
              </Button>
            }
          />

          <div className="flex flex-col gap-3 rounded-lg border bg-card p-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder={t('payments.requests.searchPlaceholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="w-full sm:w-48">
              <Select
                value={paymentRequestStatus}
                onValueChange={(val) => setPaymentRequestStatus(val)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_REQUEST_STATUS &&
                    Object.entries(PAYMENT_REQUEST_STATUS).map(([key, value]) => (
                      <SelectItem key={key} value={value}>
                        {tPaymentLabel(t, value)}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <PaymentRequestDataGrid
            source="none"
            paymentRequestId={search}
            paymentRequestStatus={paymentRequestStatus}
          />
        </div>
      )}
    </PageShell>
  )
}

export default Requests
