import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { FileKey2, HardDrive, ShieldOff } from 'lucide-react'
import { useRouter } from 'next/navigation'

import { useStorePresistStore, useWalletPresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'
import { WalletOptionCard, WalletSetupLayout } from '../WalletSetupLayout'
import { ReceiveOnlyHint } from '../ReceiveOnlyHint'

const IMPORT_STEPS = ['Choose', 'Import', 'Secure']

const WalletImport = () => {
  const { t } = useTranslation()
  const router = useRouter()

  const { isStore } = useStorePresistStore(
    useShallow((state) => ({
      isStore: state.isStore,
    }))
  )

  const { isWallet } = useWalletPresistStore(
    useShallow((state) => ({
      isWallet: state.isWallet,
    }))
  )

  useEffect(() => {
    if (!isStore) {
      router.push('/stores/create')
      return
    }
    if (isWallet) {
      router.push('/dashboard')
    }
  }, [isStore, isWallet, router])

  return (
    <WalletSetupLayout
      title={t('wallets.setup.importTitle')}
      description={t('wallets.setup.importDescription')}
      steps={IMPORT_STEPS}
      currentStep={2}
      backHref="/wallet/create"
    >
      <div className="space-y-3">
        <WalletOptionCard
          recommended
          title={t('wallets.setup.importMnemonicOrKey')}
          description={t('wallets.setup.importMnemonicOrKeyDesc')}
          icon={<FileKey2 className="h-5 w-5" />}
          onClick={() => router.push('/wallet/import/mnemonicphrase')}
        />

        <WalletOptionCard
          title={t('wallets.setup.hardwareWallet')}
          description={t('wallets.hardware.importDesc')}
          icon={<HardDrive className="h-5 w-5" />}
          onClick={() => router.push('/wallet/hardware')}
        />

        <WalletOptionCard
          title={t('wallets.setup.watchOnly')}
          description={t('wallets.watchOnly.importDesc')}
          icon={<ShieldOff className="h-5 w-5" />}
          onClick={() => router.push('/wallet/watch-only')}
        />

        <ReceiveOnlyHint />
      </div>
    </WalletSetupLayout>
  )
}

export default WalletImport
