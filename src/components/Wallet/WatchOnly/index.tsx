import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'

import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
  useWalletPresistStore,
} from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { WalletSetupLayout } from '../WalletSetupLayout'
import { ReceiveOnlyHint } from '../ReceiveOnlyHint'
import { WATCH_ONLY_CHAINS, type WatchOnlyMode } from '@/lib/wallet/watch-only-chains'

const IMPORT_STEPS = ['Choose', 'Import', 'Secure']

type PreviewAccount = {
  chainId: number
  network: number
  note: string
  address: string
}

const WatchOnlyWalletImport = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const [mode, setMode] = useState<WatchOnlyMode>('address')
  const [values, setValues] = useState<Record<number, string>>({})
  const [btcNote, setBtcNote] = useState('NATIVESEGWIT')
  const [preview, setPreview] = useState<PreviewAccount[]>([])
  const [previewing, setPreviewing] = useState(false)
  const [saving, setSaving] = useState(false)

  const { userId, network } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
      network: state.network,
    }))
  )
  const { storeId, isStore } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
      isStore: state.isStore,
    }))
  )
  const { isWallet, setWalletId, setIsWallet } = useWalletPresistStore(
    useShallow((state) => ({
      isWallet: state.isWallet,
      setWalletId: state.setWalletId,
      setIsWallet: state.setIsWallet,
    }))
  )
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const showSnack = (severity: 'success' | 'error' | 'warning', message: string) => {
    setSnackSeverity(severity)
    setSnackMessage(message)
    setSnackOpen(true)
  }

  useEffect(() => {
    if (!isStore) {
      router.push('/stores/create')
      return
    }
    if (isWallet) {
      router.push('/dashboard')
    }
  }, [isStore, isWallet, router])

  const entries = useMemo(
    () =>
      WATCH_ONLY_CHAINS.map((chain) => ({
        chain_id: chain.chainId,
        value: String(values[chain.chainId] || '').trim(),
        note: chain.key === 'bitcoin' ? btcNote : chain.note,
      })).filter((entry) => entry.value),
    [btcNote, values]
  )

  const networkId = network === 'testnet' ? 2 : 1

  const onPreview = async () => {
    if (entries.length === 0) {
      showSnack('error', t('wallets.watchOnly.needOne'))
      return
    }
    try {
      setPreviewing(true)
      const response: any = await axios.post(Http.import_watch_only_wallet, {
        user_id: userId,
        store_id: storeId,
        preview: true,
        mode,
        network: networkId,
        entries,
      })
      if (!response.result) {
        showSnack('error', response.message || t('wallets.watchOnly.previewFailed'))
        setPreview([])
        return
      }
      setPreview(response.data.accounts || [])
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      setPreview([])
    } finally {
      setPreviewing(false)
    }
  }

  const onSave = async () => {
    if (entries.length === 0 || saving) return
    try {
      setSaving(true)
      const { promptAccountPassword } = await import('@/utils/wallet-password')
      const accountPassword = await promptAccountPassword(t('wallets.watchOnly.accountPasswordPrompt'))
      if (accountPassword === null) return

      const response: any = await axios.post(Http.import_watch_only_wallet, {
        user_id: userId,
        store_id: storeId,
        account_password: accountPassword,
        mode,
        network: networkId,
        entries,
      })
      if (!response.result) {
        showSnack('error', response.message || t('wallets.watchOnly.saveFailed'))
        return
      }

      setWalletId(response.data.walletId)
      setIsWallet(true)
      try {
        await axios.post(Http.create_wallet_to_block_scan, {
          user_id: userId,
          wallet_id: response.data.walletId,
        })
      } catch (e) {
        console.error(e)
        showSnack('warning', t('wallets.watchOnly.scanRetry'))
      }
      showSnack('success', t('wallets.watchOnly.saved'))
      router.push('/dashboard')
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <WalletSetupLayout
      title={t('wallets.watchOnly.title')}
      description={t('wallets.watchOnly.description')}
      steps={IMPORT_STEPS}
      currentStep={2}
      backHref="/wallet/import"
    >
      <div className="space-y-4">
        <ReceiveOnlyHint />

        <Tabs
          value={mode}
          onValueChange={(value) => {
            setMode(value as WatchOnlyMode)
            setPreview([])
          }}
        >
          <TabsList>
            <TabsTrigger value="address">{t('wallets.watchOnly.modeAddress')}</TabsTrigger>
            <TabsTrigger value="xpub">{t('wallets.watchOnly.modeXpub')}</TabsTrigger>
          </TabsList>
          <TabsContent value="address" className="pt-3 text-sm text-muted-foreground">
            {t('wallets.watchOnly.addressHint')}
          </TabsContent>
          <TabsContent value="xpub" className="pt-3 text-sm text-muted-foreground">
            {t('wallets.watchOnly.xpubHint')}
          </TabsContent>
        </Tabs>

        <p className="text-xs text-muted-foreground">
          {network === 'testnet' ? t('wallets.watchOnly.usingTestnet') : t('wallets.watchOnly.usingMainnet')}
        </p>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t('wallets.watchOnly.chainsTitle')}</CardTitle>
            <CardDescription>{t('wallets.watchOnly.chainsDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {WATCH_ONLY_CHAINS.map((chain) => (
              <div key={chain.chainId} className="space-y-2">
                <Label htmlFor={`watch-${chain.key}`}>{chain.label}</Label>
                {chain.key === 'ethereum' ? (
                  <p className="text-xs text-muted-foreground">{t('wallets.watchOnly.evmShared')}</p>
                ) : null}
                {mode === 'xpub' && chain.key === 'bitcoin' ? (
                  <Select value={btcNote} onValueChange={setBtcNote}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NATIVESEGWIT">{t('wallets.watchOnly.btcNative')}</SelectItem>
                      <SelectItem value="NESTEDSEGWIT">{t('wallets.watchOnly.btcNested')}</SelectItem>
                      <SelectItem value="TAPROOT">{t('wallets.watchOnly.btcTaproot')}</SelectItem>
                      <SelectItem value="LEGACY">{t('wallets.watchOnly.btcLegacy')}</SelectItem>
                    </SelectContent>
                  </Select>
                ) : null}
                <Input
                  id={`watch-${chain.key}`}
                  value={values[chain.chainId] || ''}
                  placeholder={
                    mode === 'address'
                      ? t(`wallets.watchOnly.addressPlaceholder.${chain.key}`)
                      : t(`wallets.watchOnly.xpubPlaceholder.${chain.key}`)
                  }
                  onChange={(event) => {
                    setPreview([])
                    setValues((current) => ({
                      ...current,
                      [chain.chainId]: event.target.value,
                    }))
                  }}
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
            ))}

            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={onPreview} disabled={previewing || saving}>
                {previewing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {previewing ? t('wallets.watchOnly.previewing') : t('wallets.watchOnly.preview')}
              </Button>
              <Button type="button" onClick={onSave} disabled={saving || previewing || entries.length === 0}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {saving ? t('wallets.watchOnly.saving') : t('wallets.watchOnly.save')}
              </Button>
            </div>
          </CardContent>
        </Card>

        {preview.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('wallets.watchOnly.previewTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {preview
                  .filter((account) => account.network === networkId)
                  .map((account) => (
                    <li key={`${account.chainId}-${account.note}-${account.network}`} className="break-all">
                      <span className="font-medium text-foreground">
                        {WATCH_ONLY_CHAINS.find((chain) => chain.chainId === account.chainId)?.label ||
                          account.note}
                      </span>
                      {': '}
                      {account.address}
                    </li>
                  ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </WalletSetupLayout>
  )
}

export default WatchOnlyWalletImport
