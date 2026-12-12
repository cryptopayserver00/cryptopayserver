import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

type ManagePageHeaderProps = {
  title: string
  description?: string
  className?: string
  actions?: React.ReactNode
}

/** Shared header + breadcrumb for Wallet Management subpages. */
export function ManagePageHeader({
  title,
  description,
  className,
  actions,
}: ManagePageHeaderProps) {
  const { t } = useTranslation()

  return (
    <div className={cn('mb-6', className)}>
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <Link href="/wallets/manage" className="hover:text-foreground hover:underline">
          {t('wallets.manage.breadcrumb')}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />
        <span className="text-foreground">{title}</span>
      </nav>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {description ? (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  )
}