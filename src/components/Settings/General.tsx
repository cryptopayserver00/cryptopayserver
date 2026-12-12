import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Image from 'next/image'
import Link from 'next/link'
import { Check, Copy, ExternalLink, Upload, AlertCircle } from 'lucide-react'
import { SketchPicker } from 'react-color'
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
import { NumericInput } from '@/components/ui/numeric-input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
  useWalletPresistStore,
} from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { CURRENCY, FILE_TYPE } from '@/packages/constants'
import { Textarea } from '@/components/ui/textarea'
import { getSiteOrigin } from '@/utils/seo'
import { useShallow } from 'zustand/react/shallow'
import { parseNumericInputOr, toNumericInputValue } from '@/utils/number'

const General = () => {
  const { t } = useTranslation()
  const [storeName, setStoreName] = useState<string>('')
  const [storeWebsite, setStoreWebsite] = useState<string>('')
  const [brandColor, setBrandColor] = useState<any>('')
  const [logoUrl, setLogoUrl] = useState<string>('')
  const [customCssUrl, setCustomCssUrl] = useState<string>('')
  const [intro, setIntro] = useState<string>('')
  const [storeSlug, setStoreSlug] = useState<string>('')
  const [publicPage, setPublicPage] = useState<boolean>(true)
  const [copiedShare, setCopiedShare] = useState(false)
  const [currency, setCurrency] = useState<string>(CURRENCY[0])
  const [addAdditionalFeeToInvoice, setAddAdditionalFeeToInvoice] = useState<number>(1)
  const [invoiceExpiresIfNotPaidFullAmount, setInvoiceExpiresIfNotPaidFullAmount] =
    useState<string>('')
  const [invoicePaidLessThanPrecent, setInvoicePaidLessThanPrecent] = useState<string>('')
  const [storeAction, setStoreAction] = useState<'archive' | 'delete' | null>(null)
  const [storeActionBusy, setStoreActionBusy] = useState(false)

  const { resetUser } = useUserPresistStore(
    useShallow((state) => ({
      resetUser: state.resetUser,
    }))
  )

  const { resetWallet } = useWalletPresistStore(
    useShallow((state) => ({
      resetWallet: state.resetWallet,
    }))
  )

  const { storeId, resetStore, setStoreCurrency } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
      resetStore: state.resetStore,
      setStoreCurrency: state.setStoreCurrency,
    }))
  )

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const shareUrl = useMemo(() => {
    const path = storeSlug || (storeId ? `store-${storeId}` : '')
    if (!path) return ''
    return `${getSiteOrigin()}/s/${path}`
  }, [storeId, storeSlug])

  const init = async (id: number) => {
    try {
      const response: any = await axios.get(Http.find_store_by_id, {
        params: {
          id,
        },
      })

      if (response.result) {
        setStoreName(response.data.name)
        setStoreWebsite(response.data.website || '')
        setCurrency(response.data.currency)
        setBrandColor(response.data.brandColor)
        setLogoUrl(response.data.logoUrl)
        setCustomCssUrl(response.data.customCssUrl)
        setIntro(response.data.intro || '')
        setStoreSlug(response.data.slug || `store-${id}`)
        setPublicPage(response.data.publicPage !== false)
        setAddAdditionalFeeToInvoice(response.data.add_additionalFeeToInvoice)
        setInvoiceExpiresIfNotPaidFullAmount(
          toNumericInputValue(response.data.invoice_expiresIfNotPaidFullAmount)
        )
        setInvoicePaidLessThanPrecent(
          toNumericInputValue(response.data.invoicePaidLessThanPrecent)
        )
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  useEffect(() => {
    init(storeId)
  }, [storeId])

  const onClickCopyShare = async () => {
    if (!shareUrl) return
    await navigator.clipboard.writeText(shareUrl)
    setCopiedShare(true)
    setSnackSeverity('success')
    setSnackMessage(t('settings.general.publicStorePage.storePageLinkCopied'))
    setSnackOpen(true)
    window.setTimeout(() => setCopiedShare(false), 1800)
  }

  const onClickSaveStore = async () => {
    try {
      if (!CURRENCY.includes(currency)) {
        setSnackSeverity('error')
        setSnackMessage(t('settings.shared.validCurrency'))
        setSnackOpen(true)
        return
      }

      const response: any = await axios.put(Http.update_store_by_id, {
        id: storeId,
        brand_color: brandColor ? brandColor : '',
        logo_url: logoUrl ? logoUrl : '',
        custom_css_url: customCssUrl ? customCssUrl : '',
        currency: currency ? currency : '',
        website: storeWebsite ? storeWebsite : '',
        intro,
        slug: storeSlug,
        public_page: publicPage ? 1 : 2,
        allow_anyone_create_invoice: 2,
        add_additional_fee_to_invoice: addAdditionalFeeToInvoice,
        invoice_expires_if_not_paid_full_amount: parseNumericInputOr(
          invoiceExpiresIfNotPaidFullAmount,
          0
        ),
        invoice_paid_less_than_precent: parseNumericInputOr(invoicePaidLessThanPrecent, 0),
      })

      if (response.result) {
        setStoreCurrency(currency)
        setSnackSeverity('success')
        setSnackMessage(t('settings.shared.savedSuccessfully'))
        setSnackOpen(true)

        await init(storeId)
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('settings.shared.updateFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const onConfirmStoreAction = async () => {
    if (!storeAction) return
    try {
      setStoreActionBusy(true)
      const response: any = await axios.put(
        storeAction === 'archive' ? Http.archive_store_by_id : Http.delete_store_by_id,
        {
          id: storeId,
        }
      )

      if (response.result) {
        resetUser()
        resetStore()
        resetWallet()
        setStoreAction(null)

        setTimeout(() => {
          window.location.href = '/login'
        }, 1000)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('settings.general.additionalActions.storeActionFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setStoreActionBusy(false)
    }
  }

  const uploadFile = async (data: FileList | null, kind: 'logo' | 'css') => {
    try {
      if (!data || data.length !== 1) {
        setSnackSeverity('error')
        setSnackMessage(t('settings.shared.fileRequired'))
        setSnackOpen(true)
        return
      }

      const file = data[0]
      if (kind === 'css' && !file.name.toLowerCase().endsWith('.css')) {
        setSnackSeverity('error')
        setSnackMessage(t('settings.general.branding.customCssMustBeCss'))
        setSnackOpen(true)
        return
      }
      if (kind === 'logo' && file.name.toLowerCase().endsWith('.css')) {
        setSnackSeverity('error')
        setSnackMessage(t('settings.general.branding.logoMustBeImage'))
        setSnackOpen(true)
        return
      }

      const formData = new FormData()
      formData.append('file', file)

      const response: any = await axios.post(Http.upload_file, formData, {
        params: {
          file_type: FILE_TYPE.Image,
        },
      })

      if (response.result && response.data.urls[0] !== '') {
        if (kind === 'css') {
          setCustomCssUrl(response.data.urls[0])
        } else {
          setLogoUrl(response.data.urls[0])
        }

        setSnackSeverity('success')
        setSnackMessage(t('settings.shared.uploadSuccess'))
        setSnackOpen(true)
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('settings.shared.uploadFailed'))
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
    <div className="space-y-10 max-w-2xl">
      <div className="space-y-4">
        <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('settings.general.title')}</h3>

        <div className="space-y-2">
          <Label htmlFor="store-id">{t('settings.general.storeId')}</Label>
          <Input id="store-id" value={storeId} disabled />
        </div>

        <div className="space-y-2">
          <Label htmlFor="store-name">{t('settings.general.storeName')}</Label>
          <Input id="store-name" value={storeName} disabled />
        </div>

        <div className="space-y-2">
          <Label htmlFor="store-website">{t('settings.general.storeWebsite')}</Label>
          <Input
            id="store-website"
            value={storeWebsite}
            onChange={(e) => setStoreWebsite(e.target.value)}
            placeholder={t('settings.general.storeWebsitePlaceholder')}
          />
          <p className="text-xs text-muted-foreground">{t('settings.general.storeWebsiteHint')}</p>
        </div>
      </div>

      <div className="space-y-6 pt-6 border-t">
        <div>
          <h3 className="text-xl font-semibold tracking-tight text-foreground">
            {t('settings.general.publicStorePage.title')}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('settings.general.publicStorePage.description')}
          </p>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border bg-muted/30 px-4 py-3">
          <div className="min-w-0">
            <Label htmlFor="public-page" className="text-sm font-medium">
              {t('settings.general.publicStorePage.publishLabel')}
            </Label>
            <p className="text-xs text-muted-foreground">
              {t('settings.general.publicStorePage.publishHint')}
            </p>
          </div>
          <Switch
            id="public-page"
            checked={publicPage}
            onCheckedChange={setPublicPage}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="store-slug">{t('settings.general.publicStorePage.customUrl')}</Label>
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-sm text-muted-foreground">
              {t('settings.general.publicStorePage.slugPrefix')}
            </span>
            <Input
              id="store-slug"
              value={storeSlug}
              onChange={(e) =>
                setStoreSlug(
                  e.target.value
                    .toLowerCase()
                    .replace(/[_\s]+/g, '-')
                    .replace(/[^a-z0-9-]/g, '')
                    .slice(0, 48)
                )
              }
              placeholder={t('settings.general.publicStorePage.slugPlaceholder')}
              className="font-mono"
            />
          </div>
          <p className="text-xs text-muted-foreground">{t('settings.general.publicStorePage.slugHint')}</p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="store-intro">{t('settings.general.publicStorePage.promoIntro')}</Label>
          <Textarea
            id="store-intro"
            value={intro}
            onChange={(e) => setIntro(e.target.value.slice(0, 500))}
            placeholder={t('settings.general.publicStorePage.promoIntroPlaceholder')}
            rows={4}
            maxLength={500}
          />
          <p className="text-xs text-muted-foreground">{intro.length}/500</p>
        </div>

        <div className="space-y-2">
          <Label>{t('settings.general.publicStorePage.shareLink')}</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input value={shareUrl} readOnly className="font-mono text-xs" />
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="outline" onClick={() => void onClickCopyShare()} className="gap-1.5">
                {copiedShare ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {t('settings.shared.copy')}
              </Button>
              <Button type="button" variant="secondary" asChild className="gap-1.5">
                <a href={shareUrl || '#'} target="_blank" rel="noreferrer">
                  {t('settings.shared.open')}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-6 pt-6 border-t">
        <h3 className="text-xl font-semibold tracking-tight text-foreground">
          {t('settings.general.branding.title')}
        </h3>

        <div className="space-y-2">
          <Label>{t('settings.general.branding.brandColor')}</Label>
          <div className="pt-1">
            <SketchPicker color={brandColor} onChangeComplete={(e: any) => setBrandColor(e.hex)} />
          </div>
        </div>

        <div className="space-y-3">
          <Label>{t('settings.general.branding.logo')}</Label>
          {logoUrl && (
            <div className="my-2">
              <Image
                src={logoUrl}
                alt="logo"
                width={100}
                height={100}
                className="rounded-md object-contain h-25 w-25"
              />
            </div>
          )}
          <div>
            <Label htmlFor="logo-upload" className="cursor-pointer">
              <span className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:bg-primary/90 transition-colors">
                <Upload className="h-4 w-4" />
                {t('settings.shared.uploadFile')}
              </span>
              <input
                id="logo-upload"
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp,.png,.jpg,.jpeg,.gif,.webp"
                className="hidden"
                onChange={async (event) => {
                  await uploadFile(event.target.files, 'logo')
                  event.target.value = ''
                }}
              />
            </Label>
          </div>
        </div>

        <div className="space-y-3">
          <Label>{t('settings.general.branding.customCss')}</Label>
          {customCssUrl && (
            <div className="my-2">
              <Link
                href={customCssUrl}
                target="_blank"
                rel="noreferrer"
                className="text-sm text-primary underline hover:opacity-80"
              >
                {customCssUrl}
              </Link>
            </div>
          )}
          <div>
            <Label htmlFor="css-upload" className="cursor-pointer">
              <span className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:bg-primary/90 transition-colors">
                <Upload className="h-4 w-4" />
                {t('settings.shared.uploadFile')}
              </span>
              <input
                id="css-upload"
                type="file"
                accept=".css,text/css"
                className="hidden"
                onChange={async (event) => {
                  await uploadFile(event.target.files, 'css')
                  event.target.value = ''
                }}
              />
            </Label>
          </div>
          <p className="text-xs text-muted-foreground">{t('settings.general.branding.customCssHint')}</p>
        </div>
      </div>

      <div className="space-y-6 pt-6 border-t">
        <h3 className="text-xl font-semibold tracking-tight text-foreground">
          {t('settings.general.payment.title')}
        </h3>

        <div className="space-y-2">
          <Label>{t('settings.general.payment.defaultCurrency')}</Label>
          <Select value={currency} onValueChange={(val) => setCurrency(val)}>
            <SelectTrigger className="w-[300px]">
              <SelectValue placeholder={t('settings.general.payment.selectCurrency')} />
            </SelectTrigger>
            <SelectContent>
              {CURRENCY &&
                CURRENCY.length > 0 &&
                CURRENCY.map((item, index) => (
                  <SelectItem value={item} key={index}>
                    {item}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center space-x-3 pt-2">
          <Switch id="allow-invoice" checked={false} disabled />
          <Label htmlFor="allow-invoice" className="cursor-not-allowed text-muted-foreground">
            {t('settings.general.payment.allowAnyoneInvoice')}
          </Label>
        </div>

        <div className="space-y-2 pt-2">
          <div className="flex items-center space-x-2">
            <Label>{t('settings.general.payment.additionalFeeLabel')}</Label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              title={t('settings.general.payment.additionalFeeTitle')}
              aria-label={t('settings.general.payment.additionalFeeAria')}
            >
              <AlertCircle className="h-4 w-4" />
            </Button>
          </div>
          <Select
            value={String(addAdditionalFeeToInvoice)}
            onValueChange={(val) => setAddAdditionalFeeToInvoice(Number(val))}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder={t('settings.general.payment.selectFeePolicy')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">{t('settings.general.payment.feePolicyMultiPayment')}</SelectItem>
              <SelectItem value="2">{t('settings.general.payment.feePolicyEveryPayment')}</SelectItem>
              <SelectItem value="3">{t('settings.general.payment.feePolicyNever')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2 pt-2">
          <div className="flex items-center space-x-2">
            <Label htmlFor="expire-minutes">{t('settings.general.payment.expireLabel')}</Label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              title={t('settings.general.payment.expireTitle')}
              aria-label={t('settings.general.payment.expireAria')}
            >
              <AlertCircle className="h-4 w-4" />
            </Button>
          </div>
          <div className="relative w-64">
            <NumericInput
              id="expire-minutes"
              value={invoiceExpiresIfNotPaidFullAmount}
              onValueChange={setInvoiceExpiresIfNotPaidFullAmount}
              maxDecimals={0}
              className="pr-16"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
              {t('settings.shared.minutes')}
            </span>
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <div className="flex items-center space-x-2">
            <Label htmlFor="paid-percent">{t('settings.general.payment.underpaymentLabel')}</Label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              title={t('settings.general.payment.underpaymentTitle')}
              aria-label={t('settings.general.payment.underpaymentAria')}
            >
              <AlertCircle className="h-4 w-4" />
            </Button>
          </div>
          <div className="relative w-64">
            <NumericInput
              id="paid-percent"
              value={invoicePaidLessThanPrecent}
              onValueChange={setInvoicePaidLessThanPrecent}
              maxDecimals={0}
              className="pr-16"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
              {t('settings.shared.percent')}
            </span>
          </div>
        </div>

        <div className="pt-4">
          <Button
            size="lg"
            onClick={onClickSaveStore}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-8"
          >
            {t('common.save')}
          </Button>
        </div>
      </div>

      <div className="space-y-4 pt-6 border-t">
        <h3 className="text-xl font-semibold tracking-tight text-foreground">
          {t('settings.general.additionalActions.title')}
        </h3>
        <div className="flex flex-wrap gap-4">
          <Button
            variant="outline"
            onClick={() => setStoreAction('archive')}
            className="border-amber-500 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50"
          >
            {t('settings.general.additionalActions.archive')}
          </Button>

          <Button variant="destructive" onClick={() => setStoreAction('delete')}>
            {t('settings.general.additionalActions.delete')}
          </Button>
        </div>
      </div>

      <AlertDialog
        open={storeAction !== null}
        onOpenChange={(open) => {
          if (!open && !storeActionBusy) setStoreAction(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {storeAction === 'archive'
                ? t('settings.general.additionalActions.archiveTitle')
                : t('settings.general.additionalActions.deleteTitle')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {storeAction === 'archive'
                ? t('settings.general.additionalActions.archiveDescription')
                : t('settings.general.additionalActions.deleteDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={storeActionBusy}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              disabled={storeActionBusy}
              onClick={(e) => {
                e.preventDefault()
                onConfirmStoreAction()
              }}
              className={
                storeAction === 'delete'
                  ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                  : undefined
              }
            >
              {storeActionBusy
                ? t('settings.shared.working')
                : storeAction === 'archive'
                  ? t('settings.general.additionalActions.archiveStore')
                  : t('settings.general.additionalActions.deleteStore')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default General
