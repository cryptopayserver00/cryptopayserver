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
  Store,
  Users,
  Wallet,
  Webhook,
  Zap,
} from 'lucide-react'
import { SiGithub } from '@icons-pack/react-simple-icons'
import { Button } from '@/components/ui/button'
import { SiteLogo } from '@/components/Logo/SiteLogo'
import { cn } from '@/lib/utils'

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

const CAPABILITIES = [
  {
    icon: FileText,
    title: 'Invoices',
    body: 'Fixed-rate checkout with QR codes, expiry, partial payments, and live status — from the UI or store API key.',
  },
  {
    icon: Link2,
    title: 'Payment requests',
    body: 'Reusable shareable pages buyers can open later, with partial settlement tracked until the amount is filled.',
  },
  {
    icon: HandCoins,
    title: 'Pull payments & payouts',
    body: 'Refunds, rewards, and withdrawals recipients claim; payouts leave your store wallet to an address-book destination.',
  },
  {
    icon: Wallet,
    title: 'Multi-chain wallets',
    body: 'One seed across UTXO, EVM, Solana, TRON, TON, and XRP — balances, fee estimates, send/receive, and Lightning.',
  },
  {
    icon: Webhook,
    title: 'Webhooks & reporting',
    body: 'Signed payment callbacks for your backend, plus transaction lists and store reports you can export.',
  },
  {
    icon: Shield,
    title: 'Self-hosted by design',
    body: 'Keys stay on your infrastructure. Sessions, optional 2FA, RBAC, and MIT licensing — no custodian fee.',
  },
]

const PAYMENT_FLOW = [
  {
    title: 'Invoices',
    items: ['Create from dashboard or API', 'Lock fiat rate at issue time', 'QR + deep-link checkout', 'Expire and settle automatically'],
  },
  {
    title: 'Requests',
    items: ['Public payment pages', 'Reuse one link many times', 'Track partial fills', 'Notify when paid'],
  },
  {
    title: 'Pull & payout',
    items: ['Issue claimable refunds', 'Approve payout destinations', 'Send from store wallets', 'Audit in Transactions'],
  },
]

const WALLET_POINTS = [
  {
    icon: Wallet,
    title: 'Assets & networks',
    body: 'Dashboard balances across every enabled chain. Switch mainnet and testnet in one toggle while you build.',
  },
  {
    icon: Zap,
    title: 'Send, receive, Lightning',
    body: 'On-chain sends with fee controls, receive addresses, and Bitcoin Lightning backends when you connect them.',
  },
  {
    icon: BookUser,
    title: 'Address book',
    body: 'Save frequent destinations per store and network, then pick them on send and payout screens.',
  },
  {
    icon: KeyRound,
    title: 'Wallet hygiene',
    body: 'Mnemonic or private-key import, password protect, backup reminders, and per-store wallet management.',
  },
]

const PLUGINS = [
  {
    icon: Store,
    title: 'Point of Sale',
    body: 'Tablet-friendly cart, keypad, and static views for in-person crypto checkout.',
  },
  {
    icon: CircleDot,
    title: 'Pay Button',
    body: 'Embed a payment button on any site that opens a CryptoPayServer invoice.',
  },
  {
    icon: Users,
    title: 'Crowdfund',
    body: 'Collect contributions toward a goal with transparent on-chain settlement.',
  },
  {
    icon: ShoppingBag,
    title: 'Shopify',
    body: 'Connect a Shopify storefront so orders settle through your self-hosted gateway.',
  },
]

const STORE_OPS = [
  {
    title: 'Public store page',
    body: 'Publish /s/{slug} with your branding so buyers land on a page you control.',
  },
  {
    title: 'API keys',
    body: 'Issue store API keys (X-API-Key) to create invoices from your own backend.',
  },
  {
    title: 'Team & security',
    body: 'Role-based store access, session cookies, optional TOTP 2FA, and email reset.',
  },
  {
    title: 'Notifications',
    body: 'In-app alerts for payment events so operators see settlements as they land.',
  },
]

const STEPS = [
  {
    n: '01',
    title: 'Create a store & wallet',
    body: 'Register, open a store, generate or import a mnemonic, then enable the coins you accept.',
  },
  {
    n: '02',
    title: 'Configure checkout',
    body: 'Set rates, webhooks, API keys, and optional plugins — PoS, Pay Button, or Shopify.',
  },
  {
    n: '03',
    title: 'Issue an invoice',
    body: 'Pick chain and asset, lock the rate, share the payment page or embed a button.',
  },
  {
    n: '04',
    title: 'Settle on-chain',
    body: 'Watch status update as funds confirm. Use testnet faucet funds while you integrate.',
  },
]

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

function LedgerPreview() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 180)
    return () => clearTimeout(t)
  }, [])

  const rows = [
    { id: 'INV-1842', kind: 'Invoice', chain: 'ETH', amount: '0.42 ETH', status: 'Settled' },
    { id: 'INV-1843', kind: 'Invoice', chain: 'BTC', amount: '0.015 BTC', status: 'Processing' },
    { id: 'PR-2201', kind: 'Request', chain: 'SOL', amount: '12.5 SOL', status: 'Pending' },
    { id: 'PO-0911', kind: 'Payout', chain: 'TRON', amount: '240 USDT', status: 'Sent' },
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
            Live ledger
          </span>
          <span className="text-xs text-slate-500 dark:text-muted-foreground">testnet · demo</span>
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
                  row.status === 'Settled' && 'text-teal-700 dark:text-teal-300',
                  row.status === 'Sent' && 'text-teal-700 dark:text-teal-300',
                  row.status === 'Processing' && 'text-amber-700 dark:text-amber-300',
                  row.status === 'Pending' && 'text-slate-500 dark:text-muted-foreground'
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

export default function Welcome() {
  const startHref =
    process.env.NEXT_PUBLIC_DISABLE_PUBLIC_REGISTRATION === 'true' ? '/login' : '/register'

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
              Capabilities
            </a>
            <a href="#payments" className="transition-colors hover:text-slate-900 dark:hover:text-foreground">
              Payments
            </a>
            <a href="#wallets" className="transition-colors hover:text-slate-900 dark:hover:text-foreground">
              Wallets
            </a>
            <a href="#plugins" className="transition-colors hover:text-slate-900 dark:hover:text-foreground">
              Plugins
            </a>
            <Link
              href="https://docs.cryptopayserver.online"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
            >
              Docs
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            <Button
              asChild
              variant="ghost"
              className="hidden text-slate-700 sm:inline-flex dark:text-muted-foreground"
            >
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild className="bg-teal-800 text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500">
              <Link href={startHref}>
                Get started <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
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
              Accept crypto on infrastructure you control.
            </h1>

            <p className="mt-4 max-w-lg text-base leading-relaxed text-slate-600 sm:text-lg dark:text-muted-foreground">
              Self-hosted invoices, wallets, payouts, and store plugins across Bitcoin, Lightning,
              EVM, Solana, TRON, TON, and more — without handing keys or history to a custodian.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="bg-teal-800 text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500">
                <Link href={startHref}>
                  Start accepting payments <ArrowRight className="ml-1.5 h-4 w-4" />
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
                  View source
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
          Built for merchants
        </p>
        <h2
          className="mt-3 max-w-2xl text-3xl text-slate-900 sm:text-4xl dark:text-foreground"
          style={{ fontFamily: 'var(--font-cps-display), serif' }}
        >
          The same rails you run in the dashboard — invoices through wallets to plugins.
        </h2>
        <p className="mt-3 max-w-2xl text-slate-600 dark:text-muted-foreground">
          CryptoPayServer is the open-source gateway behind this stack: checkout, payouts,
          reporting, multi-chain custody on your host, and embeddable store plugins.
        </p>

        <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((item) => (
            <div key={item.title} className="border-t border-slate-900/10 pt-5 dark:border-border">
              <item.icon className="h-5 w-5 text-teal-800 dark:text-teal-300" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-foreground">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section
        id="payments"
        className="border-y border-slate-900/5 bg-white/60 dark:border-border dark:bg-card/30"
      >
        <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-800 dark:text-teal-300">
            Payments
          </p>
          <h2
            className="mt-3 max-w-2xl text-3xl text-slate-900 sm:text-4xl dark:text-foreground"
            style={{ fontFamily: 'var(--font-cps-display), serif' }}
          >
            Collect, request, refund, and pay out from one payment surface.
          </h2>
          <p className="mt-3 max-w-2xl text-slate-600 dark:text-muted-foreground">
            Matches what you already use under Payments: invoices, requests, pull payments,
            payouts, transactions, and reporting.
          </p>

          <div className="mt-12 grid gap-10 md:grid-cols-3">
            {PAYMENT_FLOW.map((col) => (
              <div key={col.title} className="border-t border-slate-900/10 pt-5 dark:border-border">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-foreground">
                  {col.title}
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {col.items.map((item) => (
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
          Wallets
        </p>
        <h2
          className="mt-3 max-w-2xl text-3xl text-slate-900 sm:text-4xl dark:text-foreground"
          style={{ fontFamily: 'var(--font-cps-display), serif' }}
        >
          One seed, many networks — manage assets without leaving the store.
        </h2>
        <p className="mt-3 max-w-2xl text-slate-600 dark:text-muted-foreground">
          Wallet management, per-chain send pages, address book destinations, and Lightning when
          you wire a backend.
        </p>

        <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2">
          {WALLET_POINTS.map((item) => (
            <div key={item.title} className="border-t border-slate-900/10 pt-5 dark:border-border">
              <item.icon className="h-5 w-5 text-teal-800 dark:text-teal-300" />
              <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-foreground">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-muted-foreground">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section
        id="plugins"
        className="border-y border-slate-900/5 bg-slate-900 text-slate-100"
      >
        <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-300">Plugins</p>
          <h2
            className="mt-3 max-w-xl text-3xl sm:text-4xl"
            style={{ fontFamily: 'var(--font-cps-display), serif' }}
          >
            Extend the store without giving up custody.
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
            Built-in apps under Plugins — each tied to a store, settling into the same wallets and
            invoices.
          </p>

          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {PLUGINS.map((plugin) => (
              <div key={plugin.title} className="border-t border-white/15 pt-5">
                <plugin.icon className="h-5 w-5 text-teal-300" />
                <h3 className="mt-3 text-base font-semibold">{plugin.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{plugin.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-800 dark:text-teal-300">
          Store operations
        </p>
        <h2
          className="mt-3 max-w-2xl text-3xl text-slate-900 sm:text-4xl dark:text-foreground"
          style={{ fontFamily: 'var(--font-cps-display), serif' }}
        >
          Settings that keep a merchant store runnable day to day.
        </h2>
        <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {STORE_OPS.map((item) => (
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
            How it works
          </p>
          <h2
            className="mt-3 max-w-xl text-3xl text-slate-900 sm:text-4xl dark:text-foreground"
            style={{ fontFamily: 'var(--font-cps-display), serif' }}
          >
            From empty server to first paid invoice.
          </h2>

          <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step) => (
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

      <section className="mx-auto max-w-6xl px-6 py-20 text-center sm:py-24">
        <h2
          className="mx-auto max-w-2xl text-3xl text-slate-900 sm:text-4xl dark:text-foreground"
          style={{ fontFamily: 'var(--font-cps-display), serif' }}
        >
          Run it on localhost:8888, or deploy your own instance.
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-slate-600 dark:text-muted-foreground">
          Switch mainnet and testnet in the app, claim faucet funds while you integrate, then go
          live when you are ready.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg" className="bg-teal-800 text-white hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500">
            <Link href={startHref}>
              Create account <ArrowRight className="ml-1.5 h-4 w-4" />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="ghost"
            className="text-slate-700 hover:bg-slate-900/5 dark:text-muted-foreground dark:hover:bg-muted dark:hover:text-foreground"
          >
            <Link href="https://docs.cryptopayserver.online" target="_blank" rel="noreferrer">
              Read the docs <ArrowUpRight className="ml-1.5 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>

      <footer className="border-t border-slate-900/5 py-10 dark:border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-sm text-slate-500 sm:flex-row dark:text-muted-foreground">
          <span>© {new Date().getFullYear()} CryptoPayServer — MIT · self-hosted</span>
          <div className="flex items-center gap-5">
            <Link
              href="https://github.com/cryptopayserver00/cryptopayserver"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900 dark:hover:text-foreground"
            >
              <SiGithub className="h-3.5 w-3.5" /> GitHub
            </Link>
            <Link
              href="https://docs.cryptopayserver.online"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
            >
              Docs
            </Link>
            <Link
              href="https://t.me/cryptopayserver"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
            >
              Telegram
            </Link>
            <Link
              href="/login"
              className="transition-colors hover:text-slate-900 dark:hover:text-foreground"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
