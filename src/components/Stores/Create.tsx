import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import { ArrowLeft, Loader2, Store } from 'lucide-react'
import { useWalletPresistStore } from '@/lib/store'
import { useSnackPresistStore } from '@/lib/store/snack'
import { useStorePresistStore } from '@/lib/store/store'
import { useUserPresistStore } from '@/lib/store/user'
import { CURRENCY, PRICE_RESOURCE, isValidPriceResource } from '@/packages/constants'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { SiteLogo } from '../Logo/SiteLogo'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useShallow } from 'zustand/react/shallow'

const CreateStore = () => {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [currency, setCurrency] = useState<string>(CURRENCY[0])
  const [priceSource, setPriceSource] = useState<string>(PRICE_RESOURCE[0])
  const [creating, setCreating] = useState(false)

  const { userId } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
    }))
  )

  const { resetWallet } = useWalletPresistStore(
    useShallow((state) => ({
      resetWallet: state.resetWallet,
    }))
  )

  const { setStoreId, setStoreName, setStoreCurrency, setStorePriceSource, setIsStore } =
    useStorePresistStore(
      useShallow((state) => ({
        setStoreId: state.setStoreId,
        setStoreName: state.setStoreName,
        setStoreCurrency: state.setStoreCurrency,
        setStorePriceSource: state.setStorePriceSource,
        setIsStore: state.setIsStore,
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

  const onCreateStore = async () => {
    try {
      if (!name.trim()) {
        showSnack('error', 'Please enter a valid name')
        return
      }

      if (!CURRENCY.includes(currency)) {
        showSnack('error', 'Please select a valid currency')
        return
      }

      if (!isValidPriceResource(priceSource)) {
        showSnack('error', 'Please select a valid price source')
        return
      }

      setCreating(true)
      const response: any = await axios.post(Http.create_store, {
        user_id: userId,
        name: name.trim(),
        currency,
        price_source: priceSource,
        website: window.location.origin,
      })

      if (response.result) {
        setStoreId(response.data.id)
        setStoreName(response.data.name)
        setStoreCurrency(response.data.currency)
        setStorePriceSource(response.data.priceSource)
        setIsStore(true)
        resetWallet()
        showSnack('success', 'Created successfully!')
        setTimeout(() => {
          window.location.href = '/dashboard'
        }, 1200)
      } else {
        showSnack('error', response.message || 'Could not create store')
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="relative flex min-h-[calc(100vh-4rem)] flex-col bg-background text-foreground">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(15,118,110,0.10),transparent_55%)] dark:bg-[radial-gradient(ellipse_at_20%_0%,rgba(45,212,191,0.10),transparent_55%)]"
        aria-hidden
      />

      <div className="relative mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-12">
        <div className="mb-6">
          <Button asChild variant="ghost" size="sm" className="-ml-2 gap-1.5 text-muted-foreground">
            <Link href="/dashboard">
              <ArrowLeft className="h-4 w-4" />
              {t('wallets.setup.backToDashboard')}
            </Link>
          </Button>
        </div>

        <div className="mb-8 flex flex-col items-center text-center">
          <SiteLogo wordmark="CryptoPayServer" size="lg" />
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-foreground">
            {t('stores.create.title')}
          </h1>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
            {t('stores.create.description')}
          </p>
        </div>

        <Card className="w-full border-border bg-card text-card-foreground shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Store className="h-4 w-4 text-muted-foreground" />
              Store details
            </CardTitle>
            <CardDescription>
              You can change currency and price source later in Store settings.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="store-name">Name</Label>
              <Input
                id="store-name"
                value={name}
                placeholder="My store"
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void onCreateStore()
                }}
              />
            </div>

            <div className="space-y-2">
              <Label>Default currency</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger>
                  <SelectValue placeholder="Select currency" />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCY.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Preferred price source</Label>
              <Select value={priceSource} onValueChange={setPriceSource}>
                <SelectTrigger>
                  <SelectValue placeholder="Select price source" />
                </SelectTrigger>
                <SelectContent>
                  {PRICE_RESOURCE.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Preferred source is tried first; unavailable sources fall back automatically.
                Binance/CoinCap support USD quotes only.
              </p>
            </div>

            <Button
              className="h-11 w-full bg-teal-800 text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500"
              disabled={creating || !name.trim()}
              onClick={() => void onCreateStore()}
            >
              {creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Create store
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              Already have a store?{' '}
              <Link
                href="/dashboard"
                className="font-medium text-teal-800 hover:text-teal-700 dark:text-teal-300 dark:hover:text-teal-200"
              >
                Go to dashboard
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default CreateStore
