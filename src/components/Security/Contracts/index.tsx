import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { ArrowRight, FileCode2 } from 'lucide-react'
import { PageHeader, PageShell } from '@/components/Layout/PageHeader'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AuditBadge } from '@/components/Security/AuditBadge'
import {
  contractPagePath,
  listContracts,
  resolveAuditStatus,
  type ContractCatalogEntry,
} from '@/lib/contracts/catalog'

function ContractCard({ entry }: { entry: ContractCatalogEntry }) {
  const { t } = useTranslation()
  const status = resolveAuditStatus(entry)

  return (
    <Link href={contractPagePath(entry.id)} className="block">
      <Card className="h-full transition-shadow hover:shadow-md">
        <CardHeader className="gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FileCode2 className="h-4 w-4" />
              </div>
              <CardTitle className="text-base">{entry.name}</CardTitle>
            </div>
            <AuditBadge status={status} />
          </div>
          <CardDescription className="leading-relaxed">{t(entry.roleKey)}</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>{entry.chains.join(' · ')}</span>
          <span className="inline-flex items-center gap-1 text-primary">
            {t('contracts.viewDetails')}
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </CardContent>
      </Card>
    </Link>
  )
}

const ContractsPage = () => {
  const { t } = useTranslation()
  const contracts = listContracts()
  const cpsContracts = contracts.filter((item) => item.kind === 'cps')
  const externalContracts = contracts.filter((item) => item.kind === 'external')

  return (
    <PageShell>
      <PageHeader title={t('contracts.title')} description={t('contracts.description')} />

      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        {t('contracts.honesty')}
      </p>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('contracts.cpsTitle')}</h2>
        <p className="text-sm text-muted-foreground">{t('contracts.cpsDescription')}</p>
        <div className="grid gap-4 md:grid-cols-2">
          {cpsContracts.map((entry) => (
            <ContractCard key={entry.id} entry={entry} />
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('contracts.externalTitle')}</h2>
        <p className="text-sm text-muted-foreground">{t('contracts.externalDescription')}</p>
        <div className="grid gap-4 md:grid-cols-2">
          {externalContracts.map((entry) => (
            <ContractCard key={entry.id} entry={entry} />
          ))}
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('contracts.tokensNote')}</p>
      </section>
    </PageShell>
  )
}

export default ContractsPage
