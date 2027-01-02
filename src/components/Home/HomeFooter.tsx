import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { SiGithub } from '@icons-pack/react-simple-icons'
import { CPS_DISCORD_URL } from '@/packages/constants/pricing'

const HomeFooter = () => {
  const { t } = useTranslation()
  return (
    <footer className="mt-auto border-t border-slate-900/5 bg-[#f7f8f6]/90 dark:border-border dark:bg-background/90">
      <div className="mx-auto flex max-w-screen-xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6 lg:px-8 dark:text-muted-foreground">
        <div className="flex flex-col items-center gap-1 sm:items-start">
          <span className="text-slate-700 dark:text-foreground">
            © {new Date().getFullYear()} CryptoPayServer
          </span>
          <span className="text-xs text-slate-400 dark:text-muted-foreground">
            {t('public.home.tagline')}
          </span>
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          <Link
            href="https://github.com/cryptopayserver00/cryptopayserver"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-foreground"
          >
            <SiGithub className="h-3.5 w-3.5" /> {t('public.home.github')}
          </Link>
          <Link
            href="https://docs.cryptopayserver.space"
            target="_blank"
            rel="noreferrer"
            className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
          >
            {t('public.home.docs')}
          </Link>
          <Link
            href="/security/contracts"
            className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
          >
            {t('public.home.contracts')}
          </Link>
          <Link
            href="https://t.me/cryptopayserver"
            target="_blank"
            rel="noreferrer"
            className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
          >
            {t('public.home.telegram')}
          </Link>
          <Link
            href={CPS_DISCORD_URL}
            target="_blank"
            rel="noreferrer"
            className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
          >
            {t('public.home.discord')}
          </Link>
          <Link
            href="/"
            className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
          >
            {t('public.home.home')}
          </Link>
        </nav>
      </div>
    </footer>
  )
}

export default HomeFooter
