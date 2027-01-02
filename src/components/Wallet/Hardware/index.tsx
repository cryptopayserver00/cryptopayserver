import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouter } from 'next/navigation'
import { HardDrive, Loader2 } from 'lucide-react'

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
import { WalletOptionCard, WalletSetupLayout } from '../WalletSetupLayout'
import { ReceiveOnlyHint } from '../ReceiveOnlyHint'
import type { HardwareAccountInput } from '@/lib/wallet/hardware'
import type { HardwareVendor } from '@/lib/wallet/kinds'
import { readHardwareWalletAccounts } from '@/lib/wallet/hardware-client'

const HardwareWalletConnect = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const [vendor, setVendor] = useState<HardwareVendor | null>(null)
  const [accounts, setAccounts] = useState<HardwareAccountInput[]>([])
  const [status, setStatus] = useState('')
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)

  const steps = useMemo(
    () => [
      t('wallets.setup.stepChoose'),
      t('wallets.setup.stepCreate'),
      t('wallets.setup.stepSecure'),
      t('wallets.setup.stepBackup'),
    ],
    [t]
  )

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

  const onReadDevice = async () => {
    if (!vendor || reading) return
    try {
      setReading(true)
      setAccounts([])
      setStatus(t('wallets.hardware.connecting'))
      const next = await readHardwareWalletAccounts(vendor, (progress) => {
        setStatus(`${progress.label} (${progress.current}/${progress.total})`)
      })
      setAccounts(next)
      setStatus(t('wallets.hardware.reviewAddresses'))
    } catch (e) {
      console.error(e)
      showSnack('error', e instanceof Error ? e.message : t('wallets.hardware.readFailed'))
      setStatus('')
    } finally {
      setReading(false)
    }
  }

  const onSave = async () => {
    if (!vendor || accounts.length === 0 || saving) return
    try {
      setSaving(true)
      const { promptAccountPassword } = await import('@/utils/wallet-password')
      const accountPassword = await promptAccountPassword(
        t('wallets.hardware.accountPasswordPrompt')
      )
      if (accountPassword === null) return

      const response: any = await axios.post(Http.import_hardware_wallet, {
        user_id: userId,
        store_id: storeId,
        account_password: accountPassword,
        vendor,
        accounts: accounts.map((account) => ({
          chain_id: account.chainId,
          network: account.network,
          note: account.note,
          path: account.path,
          address: account.address,
          public_key: account.publicKey,
          xpub: account.xpub,
          xpub_public_key: account.xpubPublicKey,
          xpub_chain_code: account.xpubChainCode,
        })),
      })

      if (!response.result) {
        showSnack('error', response.message || t('wallets.hardware.saveFailed'))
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
        showSnack('warning', t('wallets.hardware.scanRetry'))
      }
      showSnack('success', t('wallets.hardware.saved'))
      router.push('/dashboard')
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setSaving(false)
    }
  }

  const preview = accounts.filter((account) => account.network === 1)

  return (
    <WalletSetupLayout
      title={t('wallets.hardware.title')}
      description={t('wallets.hardware.description')}
      steps={steps}
      currentStep={2}
      backHref="/wallet/create"
    >
      <div className="space-y-4">
        <ReceiveOnlyHint />
        <p className="text-sm text-muted-foreground">{t('wallets.hardware.receiveOnlyHint')}</p>

        <div className="space-y-3">
          <WalletOptionCard
            recommended={vendor === 'ledger'}
            title="Ledger"
            description={t('wallets.hardware.ledgerDesc')}
            icon={<HardDrive className="h-5 w-5" />}
            onClick={() => {
              setVendor('ledger')
              setAccounts([])
              setStatus('')
            }}
            disabled={reading || saving}
          />
          <WalletOptionCard
            recommended={vendor === 'trezor'}
            title="Trezor"
            description={t('wallets.hardware.trezorDesc')}
            icon={<HardDrive className="h-5 w-5" />}
            onClick={() => {
              setVendor('trezor')
              setAccounts([])
              setStatus('')
            }}
            disabled={reading || saving}
          />
        </div>

        {vendor ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('wallets.hardware.connectTitle')}</CardTitle>
              <CardDescription>
                {vendor === 'ledger'
                  ? t('wallets.hardware.ledgerSteps')
                  : t('wallets.hardware.trezorSteps')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button onClick={onReadDevice} disabled={reading || saving} className="gap-2">
                {reading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {reading ? t('wallets.hardware.reading') : t('wallets.hardware.readDevice')}
              </Button>
              {status ? <p className="text-sm text-muted-foreground">{status}</p> : null}

              {preview.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">{t('wallets.hardware.mainnetPreview')}</p>
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {preview.map((account) => (
                      <li key={`${account.chainId}-${account.note}`} className="break-all">
                        <span className="font-medium text-foreground">{account.note}</span>
                        {': '}
                        {account.address}
                      </li>
                    ))}
                  </ul>
                  <Button onClick={onSave} disabled={saving || reading} className="gap-2">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {saving ? t('wallets.hardware.saving') : t('wallets.hardware.save')}
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </WalletSetupLayout>
  )
}

export default HardwareWalletConnect
