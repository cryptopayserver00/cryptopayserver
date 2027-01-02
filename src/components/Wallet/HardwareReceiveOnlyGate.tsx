import { ReactNode } from 'react'
import Link from 'next/link'
import { ShieldOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { useWalletReceiveOnly } from '@/hooks/useWalletReceiveOnly'

export function HardwareReceiveOnlyGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { loading, receiveOnly } = useWalletReceiveOnly()

  if (loading) {
    return <LoadingBlock label={t('wallets.manage.loadingWallet')} />
  }

  if (!receiveOnly) return <>{children}</>

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldOff className="h-5 w-5" />
            {t('wallets.receiveOnly.title')}
          </CardTitle>
          <CardDescription>{t('wallets.receiveOnly.hint')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/wallets/manage/wallet">{t('wallets.hardware.backToWallet')}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
