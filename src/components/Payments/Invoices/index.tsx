import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Image from 'next/image'
import { AlertTriangle, ArrowLeft, Plus, Search } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumericInput } from '@/components/ui/numeric-input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { PageHeader, PageShell } from '@/components/Layout/PageHeader'
import { GuideChecklist } from '@/components/Guide/GuideChecklist'

import InvoiceDataGrid from '../../DataList/InvoiceDataGrid'
import { COINGECKO_IDS, CURRENCY, ORDER_TIME, ORDER_STATUS } from '@/packages/constants'
import { IsValidEmail, IsValidHTTPUrl, IsValidJSON } from '@/utils/verify'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { CHAINNAMES, COIN, COINS } from '@/packages/constants/blockchain'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { BigDiv, RoundToTokenDecimals, parseNumericInput } from '@/utils/number'
import { FindChainIdsByChainNames, FindTokensByMainnetAndName } from '@/utils/web3'
import { GetImgSrcByChain, GetImgSrcByCrypto } from '@/utils/qrcode'
import { useShallow } from 'zustand/react/shallow'
import { tPaymentLabel } from '@/utils/payments-i18n'

const PaymentInvoices = () => {
  const { t } = useTranslation()
  const [openCreateInvoice, setOpenCreateInvoice] = useState<boolean>(false)

  const [amount, setAmount] = useState<string>('')
  const [currency, setCurrency] = useState<string>('')
  const [chainName, setChainName] = useState<CHAINNAMES>(CHAINNAMES.BITCOIN)
  const [cryptoList, setCryptoList] = useState<COIN[]>([])
  const [crypto, setCrypto] = useState<COINS>(COINS.BTC)
  const [cryptoAmount, setCryptoAmount] = useState<string>('')
  const [rate, setRate] = useState<number>(0)
  const amountNumber = parseNumericInput(amount)
  const [description, setDescription] = useState<string>('')
  const [buyerEmail, setBuyerEmail] = useState<string>('')
  const [metadata, setMetadata] = useState<string>('')
  const [notificationUrl, setNotificationUrl] = useState<string>('')
  const [notificationEmail, setNotificationEmail] = useState<string>('')
  const [showBtcLn, setShowBtcLn] = useState<boolean>(false)
  const [showBtcLnUrl, setShowBtcLnUrl] = useState<boolean>(false)
  const [sweepEnabled, setSweepEnabled] = useState<boolean | null>(null)
  const [sweepMessage, setSweepMessage] = useState('')
  const [escrowEnabled, setEscrowEnabled] = useState(false)
  const [beneficiaryAddress, setBeneficiaryAddress] = useState('')

  const [search, setSearch] = useState<string>('')
  const [orderStatus, setOrderStatus] = useState<string>(ORDER_STATUS.AllStatus)
  const [orderTime, setOrderTime] = useState<string>(ORDER_TIME.AllTime)

  const { network, userId } = useUserPresistStore(
    useShallow((state) => ({
      network: state.network,
      userId: state.userId,
    }))
  )

  const { storeId, storePriceSource, storeCurrency } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
      storePriceSource: state.storePriceSource,
      storeCurrency: state.storeCurrency,
    }))
  )

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const updateRate = async () => {
    try {
      if (!crypto || amountNumber == null || amountNumber <= 0) {
        return
      }

      const ids = COINGECKO_IDS[crypto]
      const response: any = await axios.get(Http.find_crypto_price, {
        params: {
          ids: ids,
          currency: currency,
          source: storePriceSource || undefined,
        },
      })
      if (response.result) {
        const rate = response.data?.[ids]?.[currency.toLowerCase()]
        if (!rate || !Number.isFinite(Number(rate))) {
          setSnackSeverity('error')
          setSnackMessage(t('payments.invoices.snack.fetchRateFailed'))
          setSnackOpen(true)
          return
        }
        setRate(rate)
        const coins =
          cryptoList.length > 0
            ? cryptoList
            : FindTokensByMainnetAndName(network === 'mainnet', chainName as CHAINNAMES) || []
        const coinMeta = coins.find((c) => c.name === crypto || c.symbol === crypto)
        const decimals =
          coinMeta && Number.isFinite(Number(coinMeta.decimals)) ? Number(coinMeta.decimals) : 8
        // Match server: ceil to on-chain token decimals so payable amount is transferable.
        const totalPrice = RoundToTokenDecimals(
          BigDiv(String(amountNumber), rate),
          decimals,
          'up'
        )
        setCryptoAmount(totalPrice)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  useEffect(() => {
    const next =
      storeCurrency && (CURRENCY as readonly string[]).includes(storeCurrency)
        ? storeCurrency
        : CURRENCY[0]
    setCurrency((prev) => prev || next)
  }, [storeCurrency])

  useEffect(() => {
    if (!chainName) return

    const coins = FindTokensByMainnetAndName(network === 'mainnet', chainName as CHAINNAMES)
    setCryptoList(coins)
  }, [chainName])

  useEffect(() => {
    if (!openCreateInvoice || !chainName || !network) {
      return
    }

    let cancelled = false
    const loadSweep = async () => {
      try {
        const response: any = await axios.get(Http.find_sweep_status, {
          params: {
            chain_id: FindChainIdsByChainNames(chainName),
            network: network === 'mainnet' ? 1 : 2,
          },
        })
        if (cancelled) return
        if (response.result && response.data) {
          setSweepEnabled(Boolean(response.data.enabled))
          setSweepMessage(String(response.data.message || ''))
        } else {
          setSweepEnabled(false)
          setSweepMessage(
            response.message || t('payments.invoices.snack.sweepUnavailable')
          )
        }
      } catch (e) {
        if (cancelled) return
        console.error(e)
        setSweepEnabled(false)
        setSweepMessage(t('payments.invoices.snack.sweepVerifyFailed'))
      }
    }
    void loadSweep()
    return () => {
      cancelled = true
    }
  }, [openCreateInvoice, chainName, network])

  useEffect(() => {
    if (!openCreateInvoice || !storeId) {
      setEscrowEnabled(false)
      return
    }
    let cancelled = false
    const loadEscrow = async () => {
      try {
        const response: any = await axios.get(Http.find_escrow_setting, {
          params: { store_id: storeId, user_id: userId },
        })
        if (cancelled) return
        setEscrowEnabled(Number(response?.data?.enabled) === 1)
      } catch {
        if (!cancelled) setEscrowEnabled(false)
      }
    }
    void loadEscrow()
    return () => {
      cancelled = true
    }
  }, [openCreateInvoice, storeId, userId])

  useEffect(() => {
    if (crypto && currency && amountNumber != null && amountNumber > 0) {
      void updateRate()
      return
    }
    setCryptoAmount('')
  }, [crypto, amount, currency, storePriceSource])

  const onClickCreateInvoice = async () => {
    if (amountNumber == null || amountNumber <= 0) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.snack.invalidAmount'))
      setSnackOpen(true)
      return
    }

    if (!CURRENCY.includes(currency)) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.snack.invalidCurrency'))
      setSnackOpen(true)
      return
    }

    if (!chainName) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.snack.selectNetwork'))
      setSnackOpen(true)
      return
    }

    if (sweepEnabled === false) {
      setSnackSeverity('error')
      setSnackMessage(
        sweepMessage || t('payments.invoices.snack.sweepBlocked')
      )
      setSnackOpen(true)
      return
    }

    if (!crypto) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.snack.selectCrypto'))
      setSnackOpen(true)
      return
    }

    if (!IsValidEmail(buyerEmail)) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.snack.invalidEmail'))
      setSnackOpen(true)
      return
    }

    if (metadata !== '' && !IsValidJSON(metadata)) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.snack.metadataInvalidJson'))
      setSnackOpen(true)
      return
    }

    if (notificationEmail !== '' && !IsValidEmail(notificationEmail)) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.snack.invalidEmail'))
      setSnackOpen(true)
      return
    }

    if (notificationUrl !== '' && !IsValidHTTPUrl(notificationUrl)) {
      setSnackSeverity('error')
      setSnackMessage(t('payments.invoices.snack.invalidNotificationUrl'))
      setSnackOpen(true)
      return
    }

    try {
      const response: any = await axios.post(Http.create_invoice, {
        user_id: userId,
        store_id: storeId,
        chain_id: FindChainIdsByChainNames(chainName),
        network: network === 'mainnet' ? 1 : 2,
        amount: amountNumber,
        currency,
        crypto,
        crypto_amount: cryptoAmount,
        rate,
        description,
        buyer_email: buyerEmail,
        metadata,
        notification_url: notificationUrl,
        notification_email: notificationEmail,
        show_btc_ln: showBtcLn ? 1 : 2,
        show_btc_url: showBtcLnUrl ? 1 : 2,
        ...(beneficiaryAddress.trim()
          ? { beneficiary_address: beneficiaryAddress.trim() }
          : {}),
      })

      if (response.result && response.data.orderId) {
        setSnackSeverity('success')
        setSnackMessage(t('payments.invoices.snack.createdSuccess'))
        setSnackOpen(true)
        setTimeout(() => {
          window.location.href = '/payments/invoices/' + response.data.orderId
        }, 2000)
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
      {openCreateInvoice ? (
        <div className="space-y-6">
          <PageHeader
            title={t('payments.invoices.createTitle')}
            description={t('payments.invoices.createDescription')}
            actions={
              <>
                <Button variant="outline" onClick={() => setOpenCreateInvoice(false)}>
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  {t('common.back')}
                </Button>
                <Button onClick={onClickCreateInvoice} disabled={sweepEnabled === false}>
                  {t('common.create')}
                </Button>
              </>
            }
          />

          <GuideChecklist
            guideId="invoice-create"
            storeId={storeId}
            compact
            title={t('payments.invoices.guide.createTitle')}
            description={t('payments.invoices.guide.createDescription')}
            steps={[
              {
                id: 'amount',
                title: t('payments.invoices.guide.createStepAmount'),
                description: t('payments.invoices.guide.createStepAmountDesc'),
                markable: true,
              },
              {
                id: 'buyer',
                title: t('payments.invoices.guide.createStepBuyer'),
                description: t('payments.invoices.guide.createStepBuyerDesc'),
                markable: true,
              },
              {
                id: 'notify',
                title: t('payments.invoices.guide.createStepNotify'),
                description: t('payments.invoices.guide.createStepNotifyDesc'),
                markable: true,
              },
              {
                id: 'escrow',
                title: t('payments.invoices.guide.createStepEscrow'),
                description: t('payments.invoices.guide.createStepEscrowDesc'),
                markable: true,
                done: !escrowEnabled,
              },
            ]}
          />

          {sweepEnabled === false && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>{t('payments.invoices.form.monitoringDisabledTitle')}</AlertTitle>
              <AlertDescription>
                {sweepMessage || t('payments.invoices.form.monitoringDisabledDesc')}
              </AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-semibold">
                {t('payments.invoices.form.invoiceDetails')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                <div className="space-y-2">
                  <Label className="flex items-center gap-0.5">
                    {t('payments.invoices.form.amount')}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <NumericInput
                    value={amount}
                    onValueChange={setAmount}
                    maxDecimals={2}
                    placeholder="0.00"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-0.5">
                    {t('payments.invoices.form.currency')}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Select value={currency} onValueChange={(val) => setCurrency(val)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CURRENCY?.map((item, index) => (
                        <SelectItem key={index} value={item}>
                          {item}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-0.5">
                    {t('payments.invoices.form.network')}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Select
                    value={chainName}
                    onValueChange={(val) => {
                      const net = val as CHAINNAMES
                      setChainName(net)
                      const coins = FindTokensByMainnetAndName(network === 'mainnet', net)
                      if (coins && coins.length > 0) {
                        setCrypto(coins[0].name as COINS)
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(CHAINNAMES).map(([_, val], index) => (
                        <SelectItem key={index} value={val}>
                          <div className="flex items-center gap-2">
                            <Image
                              src={GetImgSrcByChain(FindChainIdsByChainNames(val))}
                              alt="icon"
                              width={18}
                              height={18}
                              className="rounded-full h-4 w-4"
                            />
                            <span>{val}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-0.5">
                    {t('payments.invoices.form.crypto')}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Select value={crypto} onValueChange={(val) => setCrypto(val as COINS)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {cryptoList?.map((item, index) => (
                        <SelectItem key={index} value={item.name}>
                          <div className="flex items-center gap-2">
                            <Image
                              src={GetImgSrcByCrypto(item.name)}
                              alt="icon"
                              width={18}
                              height={18}
                              className="rounded-full h-4 w-4"
                            />
                            <span>{item.name}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-0.5">
                    {t('payments.invoices.form.rate')}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Input value={rate} disabled className="bg-muted text-muted-foreground" />
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-0.5">
                    {t('payments.invoices.form.cryptoAmount')}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Input value={cryptoAmount} disabled className="bg-muted text-muted-foreground" />
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <Label className="flex items-center gap-0.5">
                  {t('payments.invoices.form.itemDescription')}{' '}
                  <span className="text-destructive">*</span>
                </Label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t('payments.invoices.form.itemDescriptionPlaceholder')}
                />
              </div>

              {chainName === CHAINNAMES.BITCOIN && (
                <div className="space-y-3 pt-2">
                  <Label className="flex items-center gap-0.5">
                    {t('payments.invoices.form.supportedTxCurrencies')}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <div className="flex flex-wrap gap-6 pt-1">
                    <div className="flex items-center space-x-2">
                      <Checkbox id="btc-chain" checked disabled />
                      <Label htmlFor="btc-chain" className="cursor-pointer">
                        BTC-CHAIN
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="btc-ln"
                        checked={showBtcLn}
                        onCheckedChange={(checked) => setShowBtcLn(!!checked)}
                      />
                      <Label htmlFor="btc-ln" className="cursor-pointer">
                        BTC-LN
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="btc-lnurl"
                        checked={showBtcLnUrl}
                        onCheckedChange={(checked) => setShowBtcLnUrl(!!checked)}
                      />
                      <Label htmlFor="btc-lnurl" className="cursor-pointer">
                        BTC-LNURL
                      </Label>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-semibold">
                {t('payments.invoices.form.customerInfo')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 max-w-xl">
                <Label className="flex items-center gap-0.5">
                  {t('payments.invoices.form.buyerEmail')}{' '}
                  <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder={t('payments.invoices.form.buyerEmailPlaceholder')}
                />
              </div>
            </CardContent>
          </Card>

          {escrowEnabled ? (
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-base font-semibold">
                  {t('payments.invoices.form.escrowTitle')}
                </CardTitle>
                <CardDescription>{t('payments.invoices.form.escrowCardDesc')}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-w-xl">
                  <Label htmlFor="beneficiary-address">
                    {t('payments.invoices.form.beneficiaryAddress')}
                  </Label>
                  <Input
                    id="beneficiary-address"
                    value={beneficiaryAddress}
                    onChange={(e) => setBeneficiaryAddress(e.target.value)}
                    placeholder={t('payments.invoices.form.beneficiaryPlaceholder')}
                    className="font-mono text-xs"
                  />
                  <p className="text-xs text-muted-foreground">
                    {t('payments.invoices.form.beneficiaryHint')}
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-semibold">
                {t('payments.invoices.form.additionalOptions')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="metadata">
                  <AccordionTrigger className="text-sm font-medium">
                    {t('payments.invoices.form.metadata')}
                  </AccordionTrigger>
                  <AccordionContent className="space-y-3 pt-2">
                    <CardDescription>{t('payments.invoices.form.metadataDesc')}</CardDescription>
                    <div className="space-y-1.5 max-w-2xl">
                      <Label className="text-xs">{t('payments.invoices.form.metadataJson')}</Label>
                      <Textarea
                        rows={6}
                        value={metadata}
                        onChange={(e) => setMetadata(e.target.value)}
                        placeholder='{\n  "key": "value"\n}'
                        className="font-mono text-xs"
                      />
                    </div>
                  </AccordionContent>
                </AccordionItem>

                <AccordionItem value="notifications">
                  <AccordionTrigger className="text-sm font-medium">
                    {t('payments.invoices.form.notifications')}
                  </AccordionTrigger>
                  <AccordionContent className="space-y-4 pt-2 max-w-2xl">
                    <div className="space-y-2">
                      <Label>{t('payments.invoices.form.notificationUrl')}</Label>
                      <Input
                        value={notificationUrl}
                        onChange={(e) => setNotificationUrl(e.target.value)}
                        placeholder={t('payments.invoices.form.notificationUrlPlaceholder')}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t('payments.invoices.form.notificationEmail')}</Label>
                      <Input
                        type="email"
                        value={notificationEmail}
                        onChange={(e) => setNotificationEmail(e.target.value)}
                        placeholder={t('payments.invoices.form.notificationEmailPlaceholder')}
                      />
                      <p className="text-xs text-muted-foreground">
                        {t('payments.invoices.form.notificationEmailHint')}
                      </p>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          <PageHeader
            title={t('payments.invoices.title')}
            description={t('payments.invoices.description')}
            actions={
              <Button onClick={() => setOpenCreateInvoice(true)} className="gap-1.5">
                <Plus className="h-4 w-4" />
                {t('payments.invoices.createInvoice')}
              </Button>
            }
          />

          <GuideChecklist
            guideId="invoices-list"
            storeId={storeId}
            compact
            title={t('payments.invoices.guide.listTitle')}
            description={t('payments.invoices.guide.listDescription')}
            steps={[
              {
                id: 'create',
                title: t('payments.invoices.guide.listStepCreate'),
                description: t('payments.invoices.guide.listStepCreateDesc'),
                markable: true,
              },
              {
                id: 'pay',
                title: t('payments.invoices.guide.listStepPay'),
                description: t('payments.invoices.guide.listStepPayDesc'),
                markable: true,
              },
              {
                id: 'escrow',
                title: t('payments.invoices.guide.listStepEscrow'),
                description: t('payments.invoices.guide.listStepEscrowDesc'),
                markable: true,
              },
            ]}
          />

          <div className="flex flex-col items-stretch gap-3 rounded-lg border bg-card p-3 sm:flex-row sm:items-center">
            <div className="relative max-w-md flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t('payments.invoices.searchPlaceholder')}
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="flex gap-3">
              <Select value={orderStatus} onValueChange={(val) => setOrderStatus(val)}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(ORDER_STATUS).map(([_, val], index) => (
                    <SelectItem key={index} value={val}>
                      {tPaymentLabel(t, val)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={orderTime} onValueChange={(val) => setOrderTime(val)}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(ORDER_TIME).map(([_, val], index) => (
                    <SelectItem key={index} value={val}>
                      {tPaymentLabel(t, val)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <InvoiceDataGrid
            source="none"
            orderStatus={orderStatus}
            orderId={search}
            time={orderTime}
          />
        </div>
      )}
    </PageShell>
  )
}

export default PaymentInvoices
