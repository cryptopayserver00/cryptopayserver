import { useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { KeyRound, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useStorePresistStore, useWalletPresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'
import { WalletOptionCard, WalletSetupLayout } from './WalletSetupLayout'

const CreateWallet = () => {
  const { t } = useTranslation()
  const router = useRouter()

  const createSteps = useMemo(
    () => [
      t('wallets.setup.stepChoose'),
      t('wallets.setup.stepCreate'),
      t('wallets.setup.stepSecure'),
      t('wallets.setup.stepBackup'),
    ],
    [t]
  )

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
      title={t('wallets.setup.createTitle')}
      description={t('wallets.setup.createDescription')}
      steps={createSteps}
      currentStep={1}
      backHref="/dashboard"
      backLabel={t('wallets.setup.backToDashboard')}
    >
      <div className="space-y-3">
        <WalletOptionCard
          recommended
          title={t('wallets.setup.createNew')}
          description={t('wallets.setup.createNewDesc')}
          icon={<Sparkles className="h-5 w-5" />}
          onClick={() => router.push('/wallet/generate')}
        />
        <WalletOptionCard
          title={t('wallets.setup.importExisting')}
          description={t('wallets.setup.importExistingDesc')}
          icon={<KeyRound className="h-5 w-5" />}
          onClick={() => router.push('/wallet/import')}
        />
      </div>
    </WalletSetupLayout>
  )
}

export default CreateWallet