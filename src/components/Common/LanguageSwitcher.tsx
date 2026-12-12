import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Languages } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { LANGUAGES, resolveLanguageCode } from '@/packages/constants'
import { useUserPresistStore } from '@/lib/store/user'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'

type LanguageSwitcherProps = {
  className?: string
  /** Compact trigger for marketing / auth headers. */
  variant?: 'header' | 'default'
}

export function LanguageSwitcher({ className, variant = 'default' }: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation()
  const { lang, setLang } = useUserPresistStore(
    useShallow((state) => ({
      lang: state.lang,
      setLang: state.setLang,
    }))
  )

  const code = resolveLanguageCode(lang || i18n.language || 'en')

  useEffect(() => {
    if (lang === '') {
      const detected = resolveLanguageCode(i18n.language || 'en')
      setLang(detected)
      void i18n.changeLanguage(detected)
      return
    }
    const next = resolveLanguageCode(lang)
    if (next !== lang) {
      setLang(next)
      return
    }
    if (i18n.language !== next) {
      void i18n.changeLanguage(next)
    }
  }, [lang, setLang, i18n])

  const onChange = (next: string) => {
    const resolved = resolveLanguageCode(next)
    setLang(resolved)
    void i18n.changeLanguage(resolved)
  }

  return (
    <Select value={code} onValueChange={onChange}>
      <SelectTrigger
        aria-label={t('common.language')}
        className={cn(
          variant === 'header'
            ? 'h-9 w-auto min-w-[7.5rem] gap-1.5 border-slate-900/10 bg-white/70 px-2.5 text-slate-700 shadow-none hover:bg-white dark:border-border dark:bg-card/70 dark:text-muted-foreground dark:hover:bg-card'
            : 'w-full',
          className
        )}
      >
        <Languages className="h-3.5 w-3.5 shrink-0 opacity-70" />
        <SelectValue placeholder={t('common.language')} />
      </SelectTrigger>
      <SelectContent align="end">
        {LANGUAGES.map((item) => (
          <SelectItem key={item.code} value={item.code}>
            {item.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export default LanguageSwitcher
