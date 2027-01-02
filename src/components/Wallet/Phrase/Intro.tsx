import { useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, ShieldAlert } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useStorePresistStore } from '@/lib/store'
import { useWalletReceiveOnly } from '@/hooks/useWalletReceiveOnly'
import { useShallow } from 'zustand/react/shallow'
import { WalletSetupLayout } from '../WalletSetupLayout'

const tips = [
  {
    title: 'Only recovery path',
    body: 'The mnemonic phrase is the only way to recover wallet assets if this server is lost.',
  },
  {
    title: 'Never share it',
    body: 'Anyone with the phrase can move funds. Support will never ask for it.',
  },
  {
    title: 'Write it offline',
    body: 'Handwrite the words and store them somewhere safe — avoid screenshots and cloud notes.',
  },
]

const PhraseIntro = () => {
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
  const { receiveOnly } = useWalletReceiveOnly()

  useEffect(() => {
    if (!isStore) {
      router.push('/stores/create')
      return
    }
    if (receiveOnly) {
      router.push('/dashboard')
    }
  }, [isStore, receiveOnly, router])

  return (
    <WalletSetupLayout
      title={t('wallets.setup.phraseIntroTitle')}
      description={t('wallets.setup.createNewDesc')}
      steps={createSteps}
      currentStep={4}
      backHref="/wallet/setPassword"
    >
      <div className="space-y-5">
        <Alert>
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Security first</AlertTitle>
          <AlertDescription>
            You are about to reveal recovery words for this store wallet. Make sure nobody can see
            your screen.
          </AlertDescription>
        </Alert>

        <ul className="space-y-3">
          {tips.map((tip) => (
            <li
              key={tip.title}
              className="flex gap-3 rounded-xl border bg-card p-4"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div className="space-y-1">
                <p className="text-sm font-medium">{tip.title}</p>
                <p className="text-sm leading-relaxed text-muted-foreground">{tip.body}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap gap-3 pt-2">
          <Button onClick={() => router.push('/wallet/phrase/backup')}>
            Back up mnemonic phrase
          </Button>
          <Button variant="outline" onClick={() => router.push('/dashboard')}>
            Backup later
          </Button>
        </div>
      </div>
    </WalletSetupLayout>
  )
}

export default PhraseIntro
