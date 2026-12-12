import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import { ArrowRight, CheckCircle2, Circle, Compass, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import {
  dismissGuide,
  getGuideStepDone,
  isGuideDismissed,
  restoreGuide,
  setGuideStepDone,
} from '@/lib/guide/storage'

export type GuideStep = {
  id: string
  title: string
  description?: string
  href?: string
  /** When true, step shows as completed (overrides local mark). */
  done?: boolean
  /** Soft mark when user clicks “Mark done”. */
  markable?: boolean
}

type Props = {
  guideId: string
  title: string
  description?: string
  steps: GuideStep[]
  storeId?: number
  className?: string
  /** Compact one-column list without card chrome. */
  compact?: boolean
  dismissible?: boolean
  /** Show a “Show guide again” control when dismissed. */
  showRestore?: boolean
}

export function GuideChecklist({
  guideId,
  title,
  description,
  steps,
  storeId,
  className,
  compact = false,
  dismissible = true,
  showRestore = true,
}: Props) {
  const { t } = useTranslation()
  const [dismissed, setDismissed] = useState(true)
  const [localDone, setLocalDone] = useState<Record<string, boolean>>({})
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const nextLocal: Record<string, boolean> = {}
    for (const step of steps) {
      if (getGuideStepDone(guideId, step.id, storeId)) nextLocal[step.id] = true
    }
    setLocalDone(nextLocal)
    setDismissed(isGuideDismissed(guideId, storeId))
    setReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guideId, storeId])

  const enriched = useMemo(
    () =>
      steps.map((step) => ({
        ...step,
        isDone: Boolean(step.done || localDone[step.id]),
      })),
    [steps, localDone]
  )

  const doneCount = enriched.filter((s) => s.isDone).length

  if (!ready) return null

  if (dismissed) {
    if (!showRestore) return null
    return (
      <div className={cn('flex justify-end', className)}>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="gap-1.5 text-muted-foreground"
          onClick={() => {
            restoreGuide(guideId, storeId)
            setDismissed(false)
          }}
        >
          <Compass className="h-3.5 w-3.5" />
          {t('guide.showSetupGuide')}
        </Button>
      </div>
    )
  }

  const body = (
    <ol className="space-y-3">
      {enriched.map((step, index) => {
        const content = (
          <div className="flex items-start gap-3">
            <div className="mt-0.5 shrink-0 text-muted-foreground">
              {step.isDone ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <Circle className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'text-sm font-medium',
                  step.isDone && 'text-muted-foreground line-through decoration-muted-foreground/60'
                )}
              >
                <span className="mr-1.5 text-xs font-normal text-muted-foreground">
                  {index + 1}.
                </span>
                {step.title}
              </p>
              {step.description ? (
                <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">
                  {step.description}
                </p>
              ) : null}
              {step.markable && !step.done ? (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto px-0 pt-1 text-xs"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    const next = !localDone[step.id]
                    setGuideStepDone(guideId, step.id, next, storeId)
                    setLocalDone((prev) => ({ ...prev, [step.id]: next }))
                  }}
                >
                  {localDone[step.id] ? t('guide.undo') : t('guide.markDone')}
                </Button>
              ) : null}
            </div>
            {step.href ? (
              <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            ) : null}
          </div>
        )

        if (step.href) {
          return (
            <li key={step.id}>
              <Link
                href={step.href}
                className="block rounded-lg border border-border/70 bg-background/60 px-3 py-2.5 transition-colors hover:bg-muted/40"
              >
                {content}
              </Link>
            </li>
          )
        }

        return (
          <li
            key={step.id}
            className="rounded-lg border border-border/70 bg-background/60 px-3 py-2.5"
          >
            {content}
          </li>
        )
      })}
    </ol>
  )

  if (compact) {
    return (
      <div className={cn('space-y-3 rounded-xl border bg-muted/20 p-4', className)}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold flex items-center gap-1.5">
              <Compass className="h-3.5 w-3.5" />
              {title}
            </p>
            {description ? (
              <p className="mt-1 text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {dismissible ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              onClick={() => {
                dismissGuide(guideId, storeId)
                setDismissed(true)
              }}
              aria-label={t('guide.dismissGuide')}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
        {body}
        <p className="text-[11px] text-muted-foreground">
          {t('guide.complete', { done: doneCount, total: enriched.length })}
        </p>
      </div>
    )
  }

  return (
    <Card className={cn('border-dashed', className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
        <div className="space-y-1">
          <CardTitle className="text-base flex items-center gap-2">
            <Compass className="h-4 w-4" />
            {title}
          </CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {doneCount}/{enriched.length}
          </span>
          {dismissible ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              onClick={() => {
                dismissGuide(guideId, storeId)
                setDismissed(true)
              }}
              aria-label={t('guide.dismissGuide')}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  )
}
