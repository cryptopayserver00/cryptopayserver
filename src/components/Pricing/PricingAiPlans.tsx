import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import axios from '@/utils/http/axios'
import { Http } from '@/utils/http/http'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CPS_TELEGRAM_URL } from '@/packages/constants/pricing'
import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
} from '@/lib/store'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { useShallow } from 'zustand/react/shallow'

type Catalog = {
  billingEnabled: boolean
  currency: string
  plans: Array<{
    code: string
    usd: number
    days: number
    monthlyRequestLimit: number
    monthlyTokenLimit: number
  }>
}

const AI_PLAN_IDS = ['byok', 'starter', 'pro', 'enterpriseAi'] as const

export function PricingAiPlans({
  variant = 'marketing',
}: {
  variant?: 'marketing' | 'dashboard'
}) {
  const { t } = useTranslation()
  const marketing = variant === 'marketing'
  const { isLogin, userId } = useUserPresistStore(
    useShallow((state) => ({ isLogin: state.isLogin, userId: state.userId }))
  )
  const { storeId } = useStorePresistStore(useShallow((state) => ({ storeId: state.storeId })))
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore()
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [buying, setBuying] = useState<string | null>(null)

  useEffect(() => {
    void axios
      .get(Http.billing_ai_plans)
      .then((resp: any) => {
        if (resp?.result) setCatalog(resp.data)
      })
      .catch(() => {
        setCatalog({ billingEnabled: false, currency: 'USD', plans: [] })
      })
  }, [])

  const notify = (severity: 'success' | 'error', message: string) => {
    setSnackSeverity(severity)
    setSnackMessage(message)
    setSnackOpen(true)
  }

  const buy = async (planCode: string) => {
    if (!isLogin || !userId) {
      window.location.href = '/login'
      return
    }
    if (!storeId) {
      notify('error', t('pricing.ai.needStore'))
      return
    }
    setBuying(planCode)
    try {
      const resp: any = await axios.post(Http.billing_buy_ai_plan, {
        store_id: storeId,
        user_id: userId,
        plan_code: planCode,
      })
      if (resp?.result && resp.data?.checkoutUrl) {
        window.location.href = resp.data.checkoutUrl
        return
      }
      notify('error', resp?.message || t('pricing.ai.buyFailed'))
    } catch (e: any) {
      notify('error', getApiErrorMessage(e, t('pricing.ai.buyFailed')))
    } finally {
      setBuying(null)
    }
  }

  return (
    <div className="mt-16">
      <p
        className={cn(
          'text-xs font-semibold uppercase tracking-[0.2em]',
          marketing ? 'text-teal-800 dark:text-teal-300' : 'text-teal-700 dark:text-teal-300'
        )}
      >
        {t('pricing.ai.eyebrow')}
      </p>
      <h3
        className={cn(
          'mt-3 max-w-2xl text-2xl sm:text-3xl',
          marketing ? 'text-slate-900 dark:text-foreground' : 'text-2xl font-semibold text-foreground'
        )}
        style={marketing ? { fontFamily: 'var(--font-cps-display), serif' } : undefined}
      >
        {t('pricing.ai.title')}
      </h3>
      <p className={cn('mt-3 max-w-2xl text-slate-600 dark:text-muted-foreground', !marketing && 'text-sm')}>
        {t('pricing.ai.body')}
      </p>

      <div className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        {AI_PLAN_IDS.map((planId) => {
          const paid = catalog?.plans.find((item) => item.code === planId)
          const includes = t(`pricing.ai.plans.${planId}.includes`, { returnObjects: true })
          const includeList = Array.isArray(includes) ? (includes as string[]) : []
          const highlighted = planId === 'pro'
          const canBuy = (planId === 'starter' || planId === 'pro') && Boolean(catalog?.billingEnabled)
          return (
            <div
              key={planId}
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
              <p
                className={cn(
                  'text-xs font-semibold uppercase tracking-[0.16em]',
                  marketing ? 'text-teal-800 dark:text-teal-300' : 'text-teal-700 dark:text-teal-300'
                )}
              >
                {t(`pricing.ai.plans.${planId}.badge`)}
              </p>
              <h4 className="mt-2 text-xl font-semibold tracking-tight">
                {t(`pricing.ai.plans.${planId}.name`)}
              </h4>
              <p className="mt-4 text-3xl font-semibold tracking-tight">
                {paid ? `$${paid.usd}` : t(`pricing.ai.plans.${planId}.price`)}
                {paid ? (
                  <span className="ml-1 text-base font-medium text-slate-500 dark:text-muted-foreground">
                    {t('pricing.perMonth')}
                  </span>
                ) : null}
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-muted-foreground">
                {paid
                  ? t('pricing.ai.quotaNote', {
                      requests: paid.monthlyRequestLimit,
                      tokens: paid.monthlyTokenLimit,
                      days: paid.days,
                    })
                  : t(`pricing.ai.plans.${planId}.priceNote`)}
              </p>
              <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
                {t(`pricing.ai.plans.${planId}.summary`)}
              </p>
              <ul className="mt-4 flex-1 space-y-2">
                {includeList.map((item) => (
                  <li key={item} className="flex gap-2 text-sm leading-relaxed">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-800 dark:text-teal-300" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              {planId === 'byok' ? (
                <Button asChild className="mt-6 w-full" variant="outline">
                  <Link href={isLogin ? '/settings?tab=ai' : '/login'}>
                    {t('pricing.ai.plans.byok.cta')}
                  </Link>
                </Button>
              ) : planId === 'enterpriseAi' ? (
                <Button asChild className="mt-6 w-full" variant="outline">
                  <Link href={CPS_TELEGRAM_URL} target="_blank" rel="noreferrer">
                    {t('pricing.ai.plans.enterpriseAi.cta')}
                  </Link>
                </Button>
              ) : (
                <Button
                  type="button"
                  className={cn(
                    'mt-6 w-full',
                    highlighted &&
                      'bg-teal-800 text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500'
                  )}
                  variant={highlighted ? 'default' : 'outline'}
                  disabled={Boolean(buying) || (Boolean(catalog) && !canBuy && Boolean(isLogin))}
                  onClick={() => void buy(planId)}
                >
                  {buying === planId ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {!isLogin
                    ? t('pricing.ai.signInToBuy')
                    : canBuy
                      ? t(`pricing.ai.plans.${planId}.cta`)
                      : t('pricing.ai.billingOff')}
                </Button>
              )}
            </div>
          )
        })}
      </div>
      {catalog && !catalog.billingEnabled ? (
        <p className="mt-4 text-sm text-slate-500 dark:text-muted-foreground">{t('pricing.ai.selfHostHint')}</p>
      ) : null}
    </div>
  )
}
