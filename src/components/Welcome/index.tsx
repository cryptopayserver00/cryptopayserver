import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Instrument_Serif, DM_Sans } from 'next/font/google'
import {
  ArrowRight,
  ArrowUpRight,
  BookUser,
  CircleDot,
  FileText,
  HandCoins,
  KeyRound,
  Link2,
  Shield,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
  Wallet,
  Webhook,
  Zap,
} from 'lucide-react'
import { SiGithub } from '@icons-pack/react-simple-icons'
import { CPS_DISCORD_URL } from '@/packages/constants/pricing'
import { Button } from '@/components/ui/button'
import { SiteLogo } from '@/components/Logo/SiteLogo'
import { PricingPlans } from '@/components/Pricing/PricingPlans'
import { LanguageSwitcher } from '@/components/Common/LanguageSwitcher'
import { cn } from '@/lib/utils'
import { useTranslation } from 'react-i18next'

const display = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-cps-display',
  display: 'swap',
})

const sans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-cps-sans',
  display: 'swap',
})

const CHAINS = [
  'Bitcoin',
  'Lightning',
  'Litecoin',
  'Bitcoin Cash',
  'Ethereum',
  'BSC',
  'Arbitrum',
  'Optimism',
  'Base',
  'Polygon',
  'Avalanche',
  'Solana',
  'TRON',
  'TON',
  'XRP',
]

const CAPABILITY_ICONS = [FileText, Link2, HandCoins, Wallet, Webhook, Sparkles, Shield] as const

const PLUGIN_ICONS = [Store, CircleDot, Users, ShoppingBag] as const

const WALLET_ICONS = [Wallet, Zap, BookUser, KeyRound] as const

function HeroVisual() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(15,118,110,0.14),transparent_55%),radial-gradient(ellipse_at_90%_10%,rgba(15,23,42,0.08),transparent_45%),linear-gradient(180deg,#F7FAF9_0%,#EEF5F3_48%,#F7FAF9_100%)] dark:bg-[radial-gradient(ellipse_at_20%_0%,rgba(45,212,191,0.12),transparent_55%),radial-gradient(ellipse_at_90%_10%,rgba(255,255,255,0.04),transparent_45%),linear-gradient(180deg,oklch(0.145_0_0)_0%,oklch(0.18_0_0)_48%,oklch(0.145_0_0)_100%)]" />
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.35] dark:opacity-[0.2]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id="cps-grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path
              d="M48 0H0V48"
              fill="none"
              stroke="currentColor"
              className="text-teal-800"
              strokeOpacity="0.12"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#cps-grid)" />
      </svg>
      <div className="absolute -right-16 top-24 h-[420px] w-[420px] rounded-full border border-teal-800/10 bg-teal-700/[0.06] blur-[1px] animate-[cps-float_10s_ease-in-out_infinite] dark:border-teal-400/15 dark:bg-teal-500/10" />
      <div className="absolute bottom-10 left-[-80px] h-[280px] w-[280px] rounded-full border border-slate-900/10 bg-slate-900/[0.04] animate-[cps-float_14s_ease-in-out_infinite_reverse] dark:border-white/10 dark:bg-white/[0.04]" />
    </div>
  )
}

type LedgerStatus = 'settled' | 'processing' | 'pending' | 'sent'

function LedgerPreview() {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 180)
    return () => clearTimeout(timer)
  }, [])

  const rows: {
    id: string
    kind: string
    chain: string
    amount: string
    status: string
    statusKey: LedgerStatus
  }[] = [
    {
      id: 'INV-1842',
      kind: t('welcome.ledger.kindInvoice'),
      chain: 'ETH',
      amount: '0.42 ETH',
      status: t('welcome.ledger.statusSettled'),
      statusKey: 'settled',
    },
    {
      id: 'INV-1843',
      kind: t('welcome.ledger.kindInvoice'),
      chain: 'BTC',
      amount: '0.015 BTC',
      status: t('welcome.ledger.statusProcessing'),
      statusKey: 'processing',
    },
    {
      id: 'PR-2201',
      kind: t('welcome.ledger.kindRequest'),
      chain: 'SOL',
      amount: '12.5 SOL',
      status: t('welcome.ledger.statusPending'),
      statusKey: 'pending',
    },
    {
      id: 'PO-0911',
      kind: t('welcome.ledger.kindPayout'),
      chain: 'TRON',
      amount: '240 USDT',
      status: t('welcome.ledger.statusSent'),
      statusKey: 'sent',
    },
  ]

  return (
    <div
      className={cn(
        'relative mx-auto w-full max-w-md transition-all duration-700',
        visible ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
      )}
    >
      <div className="overflow-hidden border border-slate-900/10 bg-white/70 backdrop-blur-sm dark:border-border dark:bg-card/70">
        <div className="flex items-center justify-between border-b border-slate-900/5 px-5 py-3 dark:border-border">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-800 dark:text-teal-300">
            {t('welcome.ledger.title')}
          </span>
          <span className="text-xs text-slate-500 dark:text-muted-foreground">
            {t('welcome.ledger.demoBadge')}
          </span>
        </div>
        <div className="divide-y divide-slate-900/5 dark:divide-border">
          {rows.map((row, i) => (
            <div
              key={row.id}
              className="flex items-center justify-between gap-3 px-5 py-3.5 transition-opacity duration-500"
              style={{ transitionDelay: `${120 + i * 90}ms`, opacity: visible ? 1 : 0 }}
            >
              <div className="min-w-0">
                <p className="font-medium text-slate-900 dark:text-foreground">{row.id}</p>
                <p className="text-xs text-slate-500 dark:text-muted-foreground">
                  {row.kind} · {row.chain} · {row.amount}
                </p>
              </div>
              <span
                className={cn(
                  'shrink-0 text-xs font-medium',
                  row.statusKey === 'settled' && 'text-teal-700 dark:text-teal-300',
                  row.statusKey === 'sent' && 'text-teal-700 dark:text-teal-300',
                  row.statusKey === 'processing' && 'text-amber-700 dark:text-amber-300',
                  row.statusKey === 'pending' && 'text-slate-500 dark:text-muted-foreground'
                )}
              >
                {row.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

type TitledBody = { title: string; body: string }
type FlowColumn = { title: string; items: string[] }
type StepCard = { n: string; title: string; body: string }

export default function Welcome() {
  const { t } = useTranslation()
  const startHref =
    process.env.NEXT_PUBLIC_DISABLE_PUBLIC_REGISTRATION === 'true' ? '/login' : '/register'

  const capabilityRaw = t('welcome.capabilityCards', { returnObjects: true })
  const flowsRaw = t('welcome.flows', { returnObjects: true })
  const pluginsRaw = t('welcome.pluginCards', { returnObjects: true })
  const walletPointsRaw = t('welcome.walletPoints', { returnObjects: true })
  const storeOpsRaw = t('welcome.storeOps', { returnObjects: true })
  const stepsRaw = t('welcome.steps', { returnObjects: true })
  const capabilityCards = Array.isArray(capabilityRaw) ? (capabilityRaw as TitledBody[]) : []
  const paymentFlows = Array.isArray(flowsRaw) ? (flowsRaw as FlowColumn[]) : []
  const pluginCards = Array.isArray(pluginsRaw) ? (pluginsRaw as TitledBody[]) : []
  const walletPoints = Array.isArray(walletPointsRaw) ? (walletPointsRaw as TitledBody[]) : []
  const storeOps = Array.isArray(storeOpsRaw) ? (storeOpsRaw as TitledBody[]) : []
  const steps = Array.isArray(stepsRaw) ? (stepsRaw as StepCard[]) : []

  return (
    <div
      className={cn(
        display.variable,
        sans.variable,
        'min-h-screen bg-[#F7FAF9] text-slate-900 antialiased dark:bg-background dark:text-foreground'
      )}
      style={{ fontFamily: 'var(--font-cps-sans), ui-sans-serif, system-ui, sans-serif' }}
    >
      <header className="relative z-20 border-b border-slate-900/5 bg-[#F7FAF9]/80 backdrop-blur-md dark:border-border dark:bg-background/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <SiteLogo href="/" wordmark="CryptoPayServer" size="md" displayWordmark />
          <nav className="hidden items-center gap-7 text-sm text-slate-600 md:flex dark:text-muted-foreground">
            <a href="#capabilities" className="transition-colors hover:text-slate-900 dark:hover:text-foreground">
              {t('welcome.capabilities')}
            </a>
            <a href="#payments" className="transition-colors hover:text-slate-900 dark:hover:text-foreground">
              {t('welcome.payments')}
            </a>
            <a href="#wallets" className="transition-colors hover:text-slate-900 dark:hover:text-foreground">
              {t('welcome.wallets')}
            </a>
            <a href="#plugins" className="transition-colors hover:text-slate-900 dark:hover:text-foreground">
              {t('welcome.plugins')}
            </a>
            <a href="#pricing" className="transition-colors hover:text-slate-900 dark:hover:text-foreground">
              {t('welcome.pricing')}
            </a>
            <a href="#faq" className="transition-colors hover:text-slate-900 dark:hover:text-foreground">
              {t('welcome.faq')}
            </a>
            <Link
              href="https://docs.cryptopayserver.space"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
            >
              {t('common.docs')}
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher variant="header" />
            <Button
              asChild
              variant="ghost"
              className="hidden text-slate-700 sm:inline-flex dark:text-muted-foreground"
            >
              <Link href="/login">{t('welcome.signIn')}</Link>
            </Button>
            <Button asChild className="bg-teal-800 text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500">
              <Link href={startHref}>
                {t('welcome.getStarted')} <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <section className="relative isolate min-h-[calc(100vh-4.25rem)] overflow-hidden">
        <HeroVisual />

        <div className="relative z-10 mx-auto grid max-w-6xl gap-12 px-6 pb-16 pt-16 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:pb-24 lg:pt-20">
          <div>
            <p
              className="text-4xl leading-none text-teal-800 sm:text-5xl md:text-6xl dark:text-teal-300"
              style={{ fontFamily: 'var(--font-cps-display), serif' }}
            >
              CryptoPayServer
            </p>

            <h1 className="mt-6 max-w-xl text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-foreground">
              {t('welcome.heroTitle')}
            </h1>

            <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600 sm:text-lg dark:text-muted-foreground">
              {t('welcome.heroBody')}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="bg-teal-800 text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500">
                <Link href={startHref}>
                  {t('welcome.startAccepting')} <ArrowRight className="ml-1.5 h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-slate-900/15 bg-white/60 text-slate-800 hover:bg-white dark:border-border dark:bg-card/60 dark:text-foreground dark:hover:bg-card"
              >
                <Link
                  href="https://github.com/cryptopayserver00/cryptopayserver"
                  target="_blank"
                  rel="noreferrer"
                >
                  <SiGithub className="mr-1.5 h-4 w-4" />
                  {t('welcome.viewSource')}
                </Link>
              </Button>
            </div>
          </div>

          <LedgerPreview />
        </div>
      </section>

      <section className="border-y border-slate-900/5 bg-white/50 py-4 dark:border-border dark:bg-card/40">
        <div className="overflow-hidden">
          <div
            className="flex w-max gap-10 text-sm font-medium text-slate-500 dark:text-muted-foreground"
            style={{ animation: 'cps-marquee 36s linear infinite' }}
          >
            {[...CHAINS, ...CHAINS].map((c, i) => (
              <span key={`${c}-${i}`} className="whitespace-nowrap">
                {c}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section id="capabilities" className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-800 dark:text-teal-300">
          {t('welcome.builtForMerchants')}
        </p>
        <h2
          className="mt-3 max-w-2xl text-3xl text-slate-900 sm:text-4xl dark:text-foreground"
          style={{ fontFamily: 'var(--font-cps-display), serif' }}
        >
          {t('welcome.capabilitiesTitle')}
        </h2>
        <p className="mt-3 max-w-2xl text-slate-600 dark:text-muted-foreground">
          {t('welcome.capabilitiesBody')}
        </p>

        <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {capabilityCards.map((item, index) => {
            const Icon = CAPABILITY_ICONS[index] ?? FileText
            return (
            <div key={item.title} className="border-t border-slate-900/10 pt-5 dark:border-border">
              <Icon className="h-5 w-5 text-teal-800 dark:text-teal-300" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-foreground">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
                {item.body}
              </p>
            </div>
            )
          })}
        </div>
      </section>

      <section
        id="payments"
        className="border-y border-slate-900/5 bg-white/60 dark:border-border dark:bg-card/30"
      >
        <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-800 dark:text-teal-300">
            {t('welcome.payments')}
          </p>
          <h2
            className="mt-3 max-w-2xl text-3xl text-slate-900 sm:text-4xl dark:text-foreground"
            style={{ fontFamily: 'var(--font-cps-display), serif' }}
          >
            {t('welcome.paymentsTitle')}
          </h2>
          <p className="mt-3 max-w-2xl text-slate-600 dark:text-muted-foreground">
            {t('welcome.paymentsBody')}
          </p>

          <div className="mt-12 grid gap-10 md:grid-cols-3">
            {paymentFlows.map((col) => (
              <div key={col.title} className="border-t border-slate-900/10 pt-5 dark:border-border">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-foreground">
                  {col.title}
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {(col.items ?? []).map((item) => (
                    <li
                      key={item}
                      className="flex gap-2 text-sm leading-relaxed text-slate-600 dark:text-muted-foreground"
                    >
                      <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-teal-700 dark:bg-teal-400" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="wallets" className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-800 dark:text-teal-300">
          {t('welcome.wallets')}
        </p>
        <h2
          className="mt-3 max-w-2xl text-3xl text-slate-900 sm:text-4xl dark:text-foreground"
          style={{ fontFamily: 'var(--font-cps-display), serif' }}
        >
          {t('welcome.walletsTitle')}
        </h2>
        <p className="mt-3 max-w-2xl text-slate-600 dark:text-muted-foreground">
          {t('welcome.walletsBody')}
        </p>

        <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2">
          {walletPoints.map((item, index) => {
            const Icon = WALLET_ICONS[index] ?? Wallet
            return (
            <div key={item.title} className="border-t border-slate-900/10 pt-5 dark:border-border">
              <Icon className="h-5 w-5 text-teal-800 dark:text-teal-300" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-foreground">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
                {item.body}
              </p>
            </div>
            )
          })}
        </div>
      </section>

      <section
        id="plugins"
        className="border-y border-slate-900/5 bg-slate-900 text-slate-100"
      >
        <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-300">{t('welcome.plugins')}</p>
          <h2
            className="mt-3 max-w-xl text-3xl sm:text-4xl"
            style={{ fontFamily: 'var(--font-cps-display), serif' }}
          >
            {t('welcome.pluginsTitle')}
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
            {t('welcome.pluginsBody')}
          </p>

          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {pluginCards.map((plugin, index) => {
              const Icon = PLUGIN_ICONS[index] ?? Store
              return (
              <div key={plugin.title} className="border-t border-white/15 pt-5">
                <Icon className="h-5 w-5 text-teal-300" />
                <h3 className="mt-3 text-base font-semibold">{plugin.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{plugin.body}</p>
              </div>
              )
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-800 dark:text-teal-300">
          {t('welcome.storeOperations')}
        </p>
        <h2
          className="mt-3 max-w-2xl text-3xl text-slate-900 sm:text-4xl dark:text-foreground"
          style={{ fontFamily: 'var(--font-cps-display), serif' }}
        >
          {t('welcome.storeOperationsTitle')}
        </h2>
        <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {storeOps.map((item) => (
            <div key={item.title} className="border-t border-slate-900/10 pt-5 dark:border-border">
              <h3 className="text-base font-semibold text-slate-900 dark:text-foreground">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="border-y border-slate-900/5 bg-white/60 dark:border-border dark:bg-card/30">
        <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-800 dark:text-teal-300">
            {t('welcome.howItWorks')}
          </p>
          <h2
            className="mt-3 max-w-xl text-3xl text-slate-900 sm:text-4xl dark:text-foreground"
            style={{ fontFamily: 'var(--font-cps-display), serif' }}
          >
            {t('welcome.howItWorksTitle')}
          </h2>

          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step) => (
              <div key={step.n} className="border-t border-slate-900/10 pt-5 dark:border-border">
                <p className="font-mono text-sm text-teal-800/80 dark:text-teal-300/80">{step.n}</p>
                <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-foreground">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-slate-900/5 bg-[#F7FAF9] dark:border-border dark:bg-background">
        <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
          <PricingPlans variant="marketing" showFaq />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20 text-center sm:py-24">
        <h2
          className="mx-auto max-w-2xl text-3xl text-slate-900 sm:text-4xl dark:text-foreground"
          style={{ fontFamily: 'var(--font-cps-display), serif' }}
        >
          {t('welcome.ctaTitle')}
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-slate-600 dark:text-muted-foreground">
          {t('welcome.ctaBody')}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg" className="bg-teal-800 text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500">
            <Link href={startHref}>
              {t('welcome.createAccount')} <ArrowRight className="ml-1.5 h-4 w-4" />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="ghost"
            className="text-slate-700 hover:bg-slate-900/5 dark:text-muted-foreground dark:hover:bg-muted dark:hover:text-foreground"
          >
            <Link href="https://docs.cryptopayserver.space" target="_blank" rel="noreferrer">
              {t('welcome.readDocs')} <ArrowUpRight className="ml-1.5 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>

      <footer className="border-t border-slate-900/5 py-10 dark:border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-sm text-slate-500 sm:flex-row dark:text-muted-foreground">
          <span>
            © {new Date().getFullYear()} CryptoPayServer — {t('welcome.footerTag')}
          </span>
          <div className="flex items-center gap-5">
            <Link
              href="https://github.com/cryptopayserver00/cryptopayserver"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-foreground"
            >
              <SiGithub className="h-3.5 w-3.5" /> {t('common.github')}
            </Link>
            <Link
              href="https://docs.cryptopayserver.space"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
            >
              {t('common.docs')}
            </Link>
            <Link
              href="https://t.me/cryptopayserver"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
            >
              {t('common.telegram')}
            </Link>
            <Link
              href={CPS_DISCORD_URL}
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
            >
              {t('common.discord')}
            </Link>
            <Link
              href="/login"
              className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
            >
              {t('nav.dashboard')}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
