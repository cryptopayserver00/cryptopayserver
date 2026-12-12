import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { LANGUAGES, resolveLanguageCode } from '@/packages/constants'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'

export const Checkout = () => {
  const { t } = useTranslation()
  const [id, setId] = useState<number>(0)
  const [customHtmlTitle, setCustomHtmlTitle] = useState<string>('')
  const [language, setLanguage] = useState<string>('')
  const [showDetectLanguage, setShowDetectLanguage] = useState<boolean>(false)
  const [showPayInWalletButton, setShowPayInWalletButton] = useState<boolean>(false)
  const [showPaymentConfetti, setShowPaymentConfetti] = useState<boolean>(false)
  const [showPaymentList, setShowPaymentList] = useState<boolean>(false)
  const [showPaymentMethod, setShowPaymentMethod] = useState<boolean>(false)
  const [showPublicReceiptPage, setShowPublicReceiptPage] = useState<boolean>(false)
  const [showQrcodeReceipt, setShowQrcodeReceipt] = useState<boolean>(false)
  const [showRedirectUrl, setShowRedirectUrl] = useState<boolean>(false)
  const [showSound, setShowSound] = useState<boolean>(false)
  const [supportUrl, setSupportUrl] = useState<string>('')
  const [showHeader, setShowHeader] = useState<boolean>(false)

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

  const init = async (storeId: number, userId: number) => {
    try {
      const response: any = await axios.get(Http.find_checkout_setting_by_id, {
        params: {
          store_id: storeId,
          user_id: userId,
        },
      })

      if (response.result) {
        setId(response.data.id)
        setShowPaymentConfetti(response.data.showPaymentConfetti === 1)
        setShowSound(response.data.showSound === 1)
        setShowPayInWalletButton(response.data.showPayInWalletButton === 1)
        setCustomHtmlTitle(response.data.customHtmlTitle || '')
        setLanguage(resolveLanguageCode(response.data.language || 'en'))
        setShowDetectLanguage(response.data.showDetectLanguage === 1)
        setSupportUrl(response.data.supportUrl || '')
        setShowPaymentMethod(response.data.showPaymentMethod === 1)
        setShowRedirectUrl(response.data.showRedirectUrl === 1)
        setShowPublicReceiptPage(response.data.showPublicReceiptPage === 1)
        setShowPaymentList(response.data.showPaymentList === 1)
        setShowQrcodeReceipt(response.data.showQrcodeReceipt === 1)
        setShowHeader(response.data.showHeader === 1)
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

  const onClickSave = async () => {
    try {
      const response: any = await axios.put(Http.update_checkout_setting_by_id, {
        id: id,
        show_payment_confetti: showPaymentConfetti ? 1 : 2,
        show_sound: showSound ? 1 : 2,
        show_pay_in_wallet_button: showPayInWalletButton ? 1 : 2,
        show_detect_language: showDetectLanguage ? 1 : 2,
        language: language,
        custom_html_title: customHtmlTitle,
        support_url: supportUrl,
        show_payment_method: showPaymentMethod ? 1 : 2,
        show_redirect_url: showRedirectUrl ? 1 : 2,
        show_public_receipt_page: showPublicReceiptPage ? 1 : 2,
        show_payment_list: showPaymentList ? 1 : 2,
        show_qrcode_receipt: showQrcodeReceipt ? 1 : 2,
        show_header: showHeader ? 1 : 2,
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('settings.shared.savedSuccessfully'))
        setSnackOpen(true)

        await init(storeId, userId)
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

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('settings.checkout.title')}</h3>

        <div className="space-y-4">
          <div className="flex items-center space-x-3">
            <Switch
              id="confetti"
              checked={showPaymentConfetti}
              onCheckedChange={setShowPaymentConfetti}
            />
            <Label htmlFor="confetti" className="cursor-pointer">
              {t('settings.checkout.celebrateConfetti')}
            </Label>
          </div>

          <div className="flex items-center space-x-3">
            <Switch id="sound" checked={showSound} onCheckedChange={setShowSound} />
            <Label htmlFor="sound" className="cursor-pointer">
              {t('settings.checkout.enableSounds')}
            </Label>
          </div>

          <div className="flex items-center space-x-3">
            <Switch id="header" checked={showHeader} onCheckedChange={setShowHeader} />
            <Label htmlFor="header" className="cursor-pointer">
              {t('settings.checkout.showStoreHeader')}
            </Label>
          </div>

          <div className="flex items-center space-x-3">
            <Switch
              id="wallet-btn"
              checked={showPayInWalletButton}
              onCheckedChange={setShowPayInWalletButton}
            />
            <Label htmlFor="wallet-btn" className="cursor-pointer">
              {t('settings.checkout.payInWalletButton')}
            </Label>
          </div>

          <div className="flex items-start space-x-3 pt-1">
            <Switch
              id="auto-lang"
              checked={showDetectLanguage}
              onCheckedChange={setShowDetectLanguage}
              className="mt-0.5"
            />
            <div className="space-y-1">
              <Label htmlFor="auto-lang" className="cursor-pointer block">
                {t('settings.checkout.autoDetectLanguage')}
              </Label>
              <p className="text-xs text-muted-foreground">{t('settings.checkout.autoDetectLanguageHint')}</p>
            </div>
          </div>
        </div>

        <div className="space-y-5 pt-4 max-w-xl">
          <div className="space-y-2">
            <Label>{t('settings.checkout.defaultLanguage')}</Label>
            <Select value={language} onValueChange={setLanguage}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder={t('settings.checkout.selectLanguage')} />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((item) => (
                  <SelectItem value={item.code} key={item.code}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="custom-title">{t('settings.checkout.customHtmlTitle')}</Label>
            <Input
              id="custom-title"
              value={customHtmlTitle}
              onChange={(e) => setCustomHtmlTitle(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="support-url">{t('settings.checkout.supportUrl')}</Label>
            <Input
              id="support-url"
              value={supportUrl}
              onChange={(e) => setSupportUrl(e.target.value)}
            />
            <p className="text-xs text-muted-foreground leading-relaxed">{t('settings.checkout.supportUrlHint')}</p>
          </div>

          <div className="space-y-4 pt-2">
            <div className="flex items-center space-x-3">
              <Switch
                id="payment-method"
                checked={showPaymentMethod}
                onCheckedChange={setShowPaymentMethod}
              />
              <Label htmlFor="payment-method" className="cursor-pointer">
                {t('settings.checkout.paymentMethodExplicit')}
              </Label>
            </div>

            <div className="flex items-center space-x-3">
              <Switch
                id="redirect-url"
                checked={showRedirectUrl}
                onCheckedChange={setShowRedirectUrl}
              />
              <Label htmlFor="redirect-url" className="cursor-pointer">
                {t('settings.checkout.redirectAfterPaid')}
              </Label>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        <h3 className="text-xl font-semibold tracking-tight text-foreground">
          {t('settings.checkout.publicReceipt.title')}
        </h3>

        <div className="space-y-4">
          <div className="flex items-center space-x-3">
            <Switch
              id="public-receipt"
              checked={showPublicReceiptPage}
              onCheckedChange={setShowPublicReceiptPage}
            />
            <Label htmlFor="public-receipt" className="cursor-pointer">
              {t('settings.checkout.publicReceipt.enablePublicReceipt')}
            </Label>
          </div>

          <div className="flex items-center space-x-3">
            <Switch
              id="payment-list"
              checked={showPaymentList}
              onCheckedChange={setShowPaymentList}
            />
            <Label htmlFor="payment-list" className="cursor-pointer">
              {t('settings.checkout.publicReceipt.showPaymentList')}
            </Label>
          </div>

          <div className="flex items-center space-x-3">
            <Switch
              id="qrcode-receipt"
              checked={showQrcodeReceipt}
              onCheckedChange={setShowQrcodeReceipt}
            />
            <Label htmlFor="qrcode-receipt" className="cursor-pointer">
              {t('settings.checkout.publicReceipt.showQrcode')}
            </Label>
          </div>
        </div>

        <div className="pt-4">
          <Button
            size="lg"
            onClick={onClickSave}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-8"
          >
            {t('common.save')}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default Checkout