import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { applyDocumentTheme, resolveIsDark, type UserTheme } from '@/lib/theme'
import { useUserPresistStore } from '@/lib/store/user'
import { cn } from '@/lib/utils'

type ThemeToggleProps = {
  /** Compact control for sidebar footer (bottom-left). */
  variant?: 'sidebar' | 'fab'
  collapsed?: boolean
  className?: string
}

export function ThemeToggle({
  variant = 'sidebar',
  collapsed = false,
  className,
}: ThemeToggleProps) {
  const { t } = useTranslation()
  const { userTheme, setUserTheme } = useUserPresistStore(
    useShallow((state) => ({
      userTheme: state.userTheme as UserTheme,
      setUserTheme: state.setUserTheme,
    }))
  )

  const [dark, setDark] = useState(false)
  const toggleLabel = dark ? t('common.switchToLight') : t('common.switchToDark')
  const toggleTitle = dark ? t('common.lightMode') : t('common.darkMode')

  useEffect(() => {
    setDark(resolveIsDark(userTheme))
    if (userTheme !== 'auto') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setDark(resolveIsDark('auto'))
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [userTheme])

  const toggle = (next: boolean) => {
    setDark(next)
    const theme: UserTheme = next ? 'dark' : 'light'
    setUserTheme(theme)
    applyDocumentTheme(theme)
  }

  if (variant === 'fab') {
    return (
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={toggleLabel}
        title={toggleTitle}
        onClick={() => toggle(!dark)}
        className={cn(
          'fixed bottom-4 left-4 z-[60] h-11 w-11 rounded-full border bg-background/90 shadow-lg backdrop-blur-md',
          'hover:bg-muted',
          className
        )}
      >
        {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </Button>
    )
  }

  if (collapsed) {
    return (
      <button
        type="button"
        aria-label={toggleLabel}
        title={toggleTitle}
        onClick={() => toggle(!dark)}
        className={cn(
          'mb-2 flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors',
          'hover:bg-muted hover:text-foreground',
          className
        )}
      >
        {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
    )
  }

  return (
    <div
      className={cn(
        'mb-3 flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        {dark ? (
          <Moon className="h-4 w-4 shrink-0 text-foreground" />
        ) : (
          <Sun className="h-4 w-4 shrink-0 text-foreground" />
        )}
        <Label htmlFor="cps-dark-mode" className="cursor-pointer text-sm font-medium">
          {t('common.darkMode')}
        </Label>
      </div>
      <Switch
        id="cps-dark-mode"
        checked={dark}
        onCheckedChange={toggle}
        aria-label={t('common.darkMode')}
      />
    </div>
  )
}

export default ThemeToggle
