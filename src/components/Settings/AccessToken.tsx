import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export const AccessToken = () => {
  const { t } = useTranslation()

  return (
    <div className="space-y-10">
      <div className="space-y-2">
        <h3 className="text-xl font-semibold tracking-tight text-foreground">
          {t('settings.accessToken.greenfieldTitle')}
        </h3>
        <p className="text-sm text-muted-foreground">
          {t('settings.accessToken.greenfieldDescPrefix')}{' '}
          <Link href="/account?tab=apikeys" className="text-primary underline hover:opacity-80">
            {t('settings.accessToken.greenfieldLink')}
          </Link>
        </p>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-xl font-semibold tracking-tight text-foreground">
            {t('settings.accessToken.accessTokensTitle')}
          </h3>
          <Button size="lg" asChild>
            <Link href="/account?tab=apikeys">{t('settings.accessToken.manageInAccount')}</Link>
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">{t('settings.accessToken.storeApiKeysHint')}</p>
        <p className="text-sm text-muted-foreground font-medium">
          {t('settings.accessToken.noAccessTokensYet')}
        </p>
      </div>

      <div className="space-y-4">
        <h3 className="text-xl font-semibold tracking-tight text-foreground">
          {t('settings.accessToken.legacyTitle')}
        </h3>
        <p className="text-sm text-muted-foreground">{t('settings.accessToken.legacyDesc')}</p>
        <p className="text-sm font-bold font-mono bg-muted p-2.5 rounded-md inline-block">
          {t('settings.accessToken.legacyHeaderExample')}
        </p>

        <div className="space-y-2 max-w-xl pt-2">
          <Label htmlFor="legacy-api-key">{t('settings.accessToken.apiKey')}</Label>
          <div className="flex items-center gap-3">
            <Input
              id="legacy-api-key"
              disabled
              placeholder={t('settings.accessToken.useAccountApiKeys')}
              className="font-mono"
            />
            <Button size="lg" className="shrink-0" disabled>
              {t('settings.shared.generate')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AccessToken