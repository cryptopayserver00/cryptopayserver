import Link from 'next/link'
import { Check, ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { PricingAiPlans } from '@/components/Pricing/PricingAiPlans'
import {
  CPS_GITHUB_URL,
  CPS_TELEGRAM_URL,
  PRICING_PLANS,
  type PricingPlanId,
} from '@/packages/constants/pricing'

type PricingPlansProps = {
  variant?: 'marketing' | 'dashboard'
  className?: string
  showFaq?: boolean
  id?: string
}

const PLAN_CTA: Record<PricingPlanId, { href: string; external?: boolean }> = {
  free: { href: CPS_GITHUB_URL, external: true },
  cloud: { href: CPS_TELEGRAM_URL, external: true },
  enterprise: { href: CPS_TELEGRAM_URL, external: true },
}

function PlanCard({
  planId,
  variant,
}: {
  planId: PricingPlanId
  variant: 'marketing' | 'dashboard'
}) {
  const { t } = useTranslation()
  const marketing = variant === 'marketing'
  const base = `pricing.plans.${planId}`
  const includes = t(`${base}.includes`, { returnObjects: true })
  const includeList = Array.isArray(includes) ? (includes as string[]) : []
  const highlighted = planId === 'cloud'
  const cta = PLAN_CTA[planId]

  return (
    <div
      className={cn(
        'flex h-full flex-col border pt-6',
        marketing
          ? cn(
              'border-slate-900/10 px-5 pb-6 dark:border-border',
              highlighted &&
                'border-teal-800/40 bg-teal-800/[0.04] dark:border-teal-500/40 dark:bg-teal-500/10'
            )
          : cn(
              'rounded-xl border-border bg-card px-5 pb-6 shadow-sm',
              highlighted && 'border-teal-600/50 ring-1 ring-teal-600/30'
            )
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p
            className={cn(
              'text-xs font-semibold uppercase tracking-[0.16em]',
              marketing ? 'text-teal-800 dark:text-teal-300' : 'text-teal-700 dark:text-teal-300'
            )}
          >
            {t(`${base}.badge`)}
          </p>
          <h3
            className={cn(
              'mt-2 text-2xl font-semibold tracking-tight',
              marketing ? 'text-slate-900 dark:text-foreground' : 'text-foreground'
            )}
          >
            {t(`${base}.name`)}
          </h3>
        </div>
        {highlighted ? (
          <span className="rounded-full bg-teal-800 px-2.5 py-1 text-[11px] font-medium text-white dark:bg-teal-600">
            {t('pricing.recommended')}
          </span>
        ) : null}
      </div>

      <div className="mt-5">
        <p
          className={cn(
            'text-4xl font-semibold tracking-tight',
            marketing ? 'text-slate-900 dark:text-foreground' : 'text-foreground'
          )}
        >
          {t(`${base}.price`)}
          {planId === 'cloud' ? (
            <span className="ml-1 text-base font-medium text-slate-500 dark:text-muted-foreground">
              {t('pricing.perMonth')}
            </span>
          ) : null}
        </p>
        <p className="mt-1 text-sm text-slate-500 dark:text-muted-foreground">
          {t(`${base}.priceNote`)}
        </p>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
        {t(`${base}.summary`)}
      </p>

      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-muted-foreground">
        {t('pricing.whatsIncluded')}
      </p>
      <ul className="mt-3 flex-1 space-y-2.5">
        {includeList.map((item) => (
          <li
            key={item}
            className="flex gap-2.5 text-sm leading-relaxed text-slate-700 dark:text-foreground/90"
          >
            <Check
              className={cn(
                'mt-0.5 h-4 w-4 shrink-0',
                marketing ? 'text-teal-800 dark:text-teal-300' : 'text-teal-600 dark:text-teal-300'
              )}
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <Button
        asChild
        className={cn(
          'mt-8 w-full',
          highlighted
            ? 'bg-teal-800 text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500'
            : marketing
              ? 'border-slate-900/15 bg-white/70 text-slate-900 hover:bg-white dark:border-border dark:bg-card dark:text-foreground'
              : ''
        )}
        variant={highlighted ? 'default' : 'outline'}
      >
        <Link
          href={cta.href}
          {...(cta.external ? { target: '_blank', rel: 'noreferrer' } : {})}
        >
          {t(`${base}.cta`)}
          {cta.external ? <ArrowUpRight className="ml-1.5 h-4 w-4" /> : null}
        </Link>
      </Button>
    </div>
  )
}

export function PricingPlans({
  variant = 'marketing',
  className,
  showFaq = true,
  id = 'pricing',
}: PricingPlansProps) {
  const { t } = useTranslation()
  const marketing = variant === 'marketing'
  const faqs = t('pricing.faqs', { returnObjects: true })
  const faqList = Array.isArray(faqs) ? (faqs as { q: string; a: string }[]) : []

  return (
    <section id={id} className={cn(className)}>
      <div className={cn(!marketing && 'space-y-2')}>
        <p
          className={cn(
            'text-xs font-semibold uppercase tracking-[0.2em]',
            marketing ? 'text-teal-800 dark:text-teal-300' : 'text-teal-700 dark:text-teal-300'
          )}
        >
          {t('pricing.sectionEyebrow')}
        </p>
        <h2
          className={cn(
            'mt-3 max-w-2xl text-3xl sm:text-4xl',
            marketing
              ? 'text-slate-900 dark:text-foreground'
              : 'text-2xl font-semibold tracking-tight text-foreground sm:text-3xl'
          )}
          style={marketing ? { fontFamily: 'var(--font-cps-display), serif' } : undefined}
        >
          {t('pricing.sectionTitle')}
        </h2>
        <p
          className={cn(
            'mt-3 max-w-2xl text-slate-600 dark:text-muted-foreground',
            !marketing && 'text-sm'
          )}
        >
          {t('pricing.sectionBody')}
        </p>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-3">
        {PRICING_PLANS.map((plan) => (
          <PlanCard key={plan.id} planId={plan.id} variant={variant} />
        ))}
      </div>

      <PricingAiPlans variant={variant} />

      {showFaq ? (
        <div
          id="faq"
          className={cn(
            'mt-16 border-t pt-12',
            marketing ? 'border-slate-900/10 dark:border-border' : 'border-border'
          )}
        >
          <p
            className={cn(
              'text-xs font-semibold uppercase tracking-[0.2em]',
              marketing ? 'text-teal-800 dark:text-teal-300' : 'text-teal-700 dark:text-teal-300'
            )}
          >
            {t('pricing.faqEyebrow')}
          </p>
          <h3
            className={cn(
              'mt-3 text-2xl',
              marketing
                ? 'text-slate-900 dark:text-foreground'
                : 'text-xl font-semibold text-foreground'
            )}
            style={marketing ? { fontFamily: 'var(--font-cps-display), serif' } : undefined}
          >
            {t('pricing.faqTitle')}
          </h3>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {faqList.map((item) => (
              <div
                key={item.q}
                className={cn(
                  'border-t pt-4',
                  marketing ? 'border-slate-900/10 dark:border-border' : 'border-border'
                )}
              >
                <h4
                  className={cn(
                    'text-sm font-semibold',
                    marketing ? 'text-slate-900 dark:text-foreground' : 'text-foreground'
                  )}
                >
                  {item.q}
                </h4>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  )
}

export default PricingPlans
