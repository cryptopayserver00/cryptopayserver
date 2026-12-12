import { useMemo } from 'react'
import { Landmark, ShieldCheck, SquareCode } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ManagePageHeader } from '@/components/Wallets/Manage/ManagePageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { SiGithub } from '@icons-pack/react-simple-icons'

const ManageAudit = () => {
  const { t } = useTranslation()

  const features = useMemo(
    () => [
      {
        icon: ShieldCheck,
        titleKey: 'wallets.manage.audit.features.multiParty.title' as const,
        descriptionKey: 'wallets.manage.audit.features.multiParty.description' as const,
      },
      {
        icon: Landmark,
        titleKey: 'wallets.manage.audit.features.selfManagement.title' as const,
        descriptionKey: 'wallets.manage.audit.features.selfManagement.description' as const,
      },
      {
        icon: SquareCode,
        titleKey: 'wallets.manage.audit.features.openSource.title' as const,
        descriptionKey: 'wallets.manage.audit.features.openSource.description' as const,
      },
    ],
    []
  )

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <ManagePageHeader
        title={t('wallets.manage.audit.title')}
        description={t('wallets.manage.audit.description')}
      />

      <div className="rounded-2xl border bg-gradient-to-b from-muted/60 to-transparent px-6 py-16 text-center">
        <p className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t('wallets.manage.audit.heroLine1')}
        </p>
        <p className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
          {t('wallets.manage.audit.heroLine2')}
        </p>
        <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
          {t('wallets.manage.audit.heroSubtitle')}
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {features.map(({ icon: Icon, titleKey, descriptionKey }) => (
          <Card key={titleKey} className="transition-shadow hover:shadow-md">
            <CardContent className="pt-6">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold">{t(titleKey)}</h3>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{t(descriptionKey)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-10">
        <h2 className="text-lg font-semibold">{t('wallets.manage.audit.openSourceTitle')}</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {t('wallets.manage.audit.openSourceBody')}
        </p>
        <Button className="mt-4" asChild>
          <a
            href="https://github.com/cryptopayserver00/cryptopayserver"
            target="_blank"
            rel="noreferrer"
          >
            <SiGithub className="mr-2 h-4 w-4" /> {t('wallets.manage.audit.githubCta')}
          </a>
        </Button>
      </div>
    </div>
  )
}

export default ManageAudit