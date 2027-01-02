import { ShieldCheck, ShieldAlert, ShieldQuestion, Building2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import type { AuditDisplayStatus } from '@/lib/contracts/catalog'
import { cn } from '@/lib/utils'

const STATUS_CLASS: Record<AuditDisplayStatus, string> = {
  audited: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  vendor: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400',
  in_review: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-400',
  needs_reaudit: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-400',
  unaudited: 'border-border bg-muted text-muted-foreground',
}

const STATUS_ICON = {
  audited: ShieldCheck,
  vendor: Building2,
  in_review: ShieldQuestion,
  needs_reaudit: ShieldAlert,
  unaudited: ShieldQuestion,
}

export function AuditBadge({
  status,
  className,
}: {
  status: AuditDisplayStatus
  className?: string
}) {
  const { t } = useTranslation()
  const Icon = STATUS_ICON[status]

  return (
    <Badge variant="outline" className={cn('gap-1', STATUS_CLASS[status], className)}>
      <Icon className="h-3 w-3" />
      {t(`contracts.badges.${status}`)}
    </Badge>
  )
}
