import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

export function ReceiveOnlyHint({
  title,
  className,
}: {
  title?: string
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <Alert className={className}>
      <Info className="h-4 w-4" />
      <AlertTitle>{title || t('wallets.receiveOnly.title')}</AlertTitle>
      <AlertDescription>{t('wallets.receiveOnly.hint')}</AlertDescription>
    </Alert>
  )
}
