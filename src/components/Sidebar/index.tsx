import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import Image from 'next/image'
import { SidebarFooter } from './SidebarFooter'
import { SidebarHeader } from './SidebarHeader'
import {
  LayoutDashboard,
  Settings,
  UserRound,
  Wallet,
  Wrench,
  CreditCard,
  ArrowLeftRight,
  FileText,
  BarChart3,
  ClipboardList,
  HandCoins,
  Banknote,
  Puzzle,
  ShoppingBag,
  Store as StoreIcon,
  MousePointerClick,
  HeartHandshake,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  Network,
  Zap,
  Shield,
  Headset,
  MessageSquare,
  X,
} from 'lucide-react'

import BitcoinSVG from '@/assets/chain/bitcoin.svg'
import EthereumSVG from '@/assets/chain/ethereum.svg'
import BscSVG from '@/assets/chain/bsc.svg'
import LitecoinSVG from '@/assets/chain/litecoin.svg'
import XrpSVG from '@/assets/chain/xrp.svg'
import BitcoinCashSVG from '@/assets/chain/bitcoincash.svg'
import ArbitrumSVG from '@/assets/chain/arbitrum.svg'
import ArbitrumNovaSVG from '@/assets/chain/arbitrumnova.svg'
import AvalancheSVG from '@/assets/chain/avalanche.svg'
import PolygonSVG from '@/assets/chain/polygon.svg'
import BaseSVG from '@/assets/chain/base.svg'
import OptimismSVG from '@/assets/chain/optimism.svg'
import SolanaSVG from '@/assets/chain/solana.svg'
import TonSVG from '@/assets/chain/ton.svg'
import TronSVG from '@/assets/chain/tron.svg'
import { useStorePresistStore, useUserPresistStore, useWalletPresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import axios from '@/utils/http/axios'
import { useSupportChat } from '@/components/SupportChat/SupportChat'

type HomeSidebarProps = {
  collapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
  mobileOpen?: boolean
  onMobileOpenChange?: (open: boolean) => void
}

type NavItemProps = {
  href: string
  icon: React.ReactNode
  label: string
  active: boolean
  collapsed: boolean
  onNavigate?: () => void
}

type ChainNavItem = {
  href: string
  label: string
  icon: React.ReactNode
  /** Only show on mainnet when true. */
  mainnetOnly?: boolean
  match?: (pathname: string) => boolean
}

const CHAIN_NAV: ChainNavItem[] = [
  {
    href: '/wallets/bitcoin',
    label: 'Bitcoin',
    icon: <Image src={BitcoinSVG} alt="" width={18} height={18} className="h-5 w-5" />,
    match: (p) => p === '/wallets/bitcoin',
  },
  {
    href: '/wallets/bitcoin/lightning',
    label: 'Lightning',
    icon: <Zap size={18} className="text-amber-500" />,
  },
  {
    href: '/wallets/litecoin',
    label: 'Litecoin',
    icon: <Image src={LitecoinSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
  {
    href: '/wallets/xrp',
    label: 'Xrp',
    icon: <Image src={XrpSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
  {
    href: '/wallets/bitcoincash',
    label: 'Bitcoin Cash',
    icon: <Image src={BitcoinCashSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
  {
    href: '/wallets/ethereum',
    label: 'Ethereum',
    icon: <Image src={EthereumSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
  {
    href: '/wallets/tron',
    label: 'Tron',
    icon: <Image src={TronSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
  {
    href: '/wallets/solana',
    label: 'Solana',
    icon: <Image src={SolanaSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
  {
    href: '/wallets/bsc',
    label: 'Binance Smart Chain',
    icon: <Image src={BscSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
  {
    href: '/wallets/arbitrum',
    label: 'Arbitrum',
    icon: <Image src={ArbitrumSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
  {
    href: '/wallets/arbitrumnova',
    label: 'Arbitrum Nova',
    icon: <Image src={ArbitrumNovaSVG} alt="" width={18} height={18} className="h-5 w-5" />,
    mainnetOnly: true,
  },
  {
    href: '/wallets/avalanche',
    label: 'Avalanche',
    icon: <Image src={AvalancheSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
  {
    href: '/wallets/polygon',
    label: 'Polygon',
    icon: <Image src={PolygonSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
  {
    href: '/wallets/base',
    label: 'Base',
    icon: <Image src={BaseSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
  {
    href: '/wallets/optimism',
    label: 'Optimism',
    icon: <Image src={OptimismSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
  {
    href: '/wallets/ton',
    label: 'Ton',
    icon: <Image src={TonSVG} alt="" width={18} height={18} className="h-5 w-5" />,
  },
]

function isChainWalletPath(pathname: string): boolean {
  if (!pathname.startsWith('/wallets/')) return false
  if (pathname.startsWith('/wallets/assets')) return false
  if (pathname.startsWith('/wallets/manage')) return false
  if (pathname === '/wallets/send' || pathname.startsWith('/wallets/send/')) return false
  if (pathname === '/wallets/receive' || pathname.startsWith('/wallets/receive/')) return false
  return true
}

const NavItem: React.FC<NavItemProps> = ({ href, icon, label, active, collapsed, onNavigate }) => (
  <Link
    href={href}
    onClick={onNavigate}
    className={cn(
      'flex items-center gap-3 px-3 py-2 text-xs transition-colors rounded-md',
      active
        ? 'bg-sky-50 text-[#0098e5] font-semibold dark:bg-sky-950/50 dark:text-sky-300'
        : 'text-foreground/80 hover:bg-muted hover:text-foreground',
      collapsed && 'justify-center px-2'
    )}
    title={collapsed ? label : undefined}
  >
    <span className="shrink-0">{icon}</span>
    {!collapsed && <span className="truncate">{label}</span>}
  </Link>
)

const HomeSidebar = ({
  collapsed,
  onCollapsedChange,
  mobileOpen = false,
  onMobileOpenChange,
}: HomeSidebarProps) => {
  const router = useRouter()
  const { t } = useTranslation()

  const [paymentsOpen, setPaymentsOpen] = useState(router.pathname.includes('/payments'))
  const [pluginsOpen, setPluginsOpen] = useState(router.pathname.includes('/plugins'))
  const [chainsOpen, setChainsOpen] = useState(isChainWalletPath(router.pathname))

  useEffect(() => {
    if (isChainWalletPath(router.pathname)) setChainsOpen(true)
    if (router.pathname.includes('/payments')) setPaymentsOpen(true)
    if (router.pathname.includes('/plugins')) setPluginsOpen(true)
  }, [router.pathname])

  const { network, isLogin } = useUserPresistStore(
    useShallow((state) => ({
      network: state.network,
      isLogin: state.isLogin,
    }))
  )

  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)
  const supportChat = useSupportChat()

  useEffect(() => {
    if (!isLogin) {
      setIsPlatformAdmin(false)
      return
    }
    let cancelled = false
    axios
      .get('/api/admin/me')
      .then((resp: any) => {
        if (!cancelled) {
          setIsPlatformAdmin(Boolean(resp?.result && resp?.data?.isPlatformAdmin))
        }
      })
      .catch(() => {
        if (!cancelled) setIsPlatformAdmin(false)
      })
    return () => {
      cancelled = true
    }
  }, [isLogin])

  const { isWallet } = useWalletPresistStore(
    useShallow((state) => ({
      isWallet: state.isWallet,
    }))
  )

  const { isStore } = useStorePresistStore(
    useShallow((state) => ({
      isStore: state.isStore,
    }))
  )

  useEffect(() => {
    const close = () => onMobileOpenChange?.(false)
    router.events.on('routeChangeStart', close)
    return () => router.events.off('routeChangeStart', close)
  }, [router.events, onMobileOpenChange])

  useEffect(() => {
    if (!mobileOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [mobileOpen])

  const closeMobile = () => onMobileOpenChange?.(false)

  const renderNav = (opts: { iconOnly: boolean; showCollapse: boolean }) => {
    const iconOnly = opts.iconOnly

    return (
      <div className="flex flex-col h-full overflow-y-auto overflow-x-hidden py-6">
        <SidebarHeader className="mb-4" collapsed={iconOnly} />

        <nav className="flex-1 px-3 space-y-1">
          <NavItem
            href="/dashboard"
            icon={<LayoutDashboard size={18} />}
            label={t('nav.dashboard')}
            active={router.pathname === '/dashboard'}
            collapsed={iconOnly}
            onNavigate={closeMobile}
          />

          {isStore && isWallet && (
            <>
              <NavItem
                href="/settings"
                icon={<Settings size={18} />}
                label={t('nav.storeSettings')}
                active={router.pathname === '/settings'}
                collapsed={iconOnly}
                onNavigate={closeMobile}
              />
              <NavItem
                href="/assistant"
                icon={<MessageSquare size={18} />}
                label={t('nav.assistant')}
                active={router.pathname === '/assistant'}
                collapsed={iconOnly}
                onNavigate={closeMobile}
              />
              <NavItem
                href="/account"
                icon={<UserRound size={18} />}
                label={t('nav.accountSettings')}
                active={router.pathname === '/account'}
                collapsed={iconOnly}
                onNavigate={closeMobile}
              />

              <div className="pt-6 pb-2 px-3">
                <p
                  className={cn(
                    'text-[10px] font-semibold text-muted-foreground uppercase tracking-wider',
                    iconOnly ? 'hidden' : 'block'
                  )}
                >
                  {t('nav.wallets')}
                </p>
              </div>

              <NavItem
                href="/wallets/assets"
                icon={<Wallet size={18} />}
                label={t('nav.myAssets')}
                active={
                  router.pathname === '/wallets/assets' ||
                  router.pathname.startsWith('/wallets/assets/')
                }
                collapsed={iconOnly}
                onNavigate={closeMobile}
              />
              <NavItem
                href="/wallets/manage"
                icon={<Wrench size={18} />}
                label={t('nav.walletManagement')}
                active={
                  router.pathname === '/wallets/manage' ||
                  router.pathname.startsWith('/wallets/manage/')
                }
                collapsed={iconOnly}
                onNavigate={closeMobile}
              />

              <div>
                <button
                  type="button"
                  onClick={() => setChainsOpen(!chainsOpen)}
                  className={cn(
                    'w-full flex items-center justify-between px-3 py-2 text-xs transition-colors rounded-md text-foreground/80 hover:bg-muted',
                    isChainWalletPath(router.pathname) &&
                      'text-[#0098e5] font-semibold dark:text-sky-300',
                    iconOnly && 'justify-center'
                  )}
                  title={iconOnly ? t('nav.networks') : undefined}
                >
                  <div className="flex items-center gap-3">
                    <Network size={18} />
                    {!iconOnly && <span>{t('nav.networks')}</span>}
                  </div>
                  {!iconOnly && (
                    <ChevronDown
                      size={14}
                      className={cn(
                        'transition-transform duration-200',
                        chainsOpen && 'rotate-180'
                      )}
                    />
                  )}
                </button>

                {(chainsOpen || iconOnly) && (
                  <div className={cn('mt-1 space-y-1', !iconOnly && 'pl-4')}>
                    {CHAIN_NAV.filter(
                      (item) => !item.mainnetOnly || network === 'mainnet'
                    ).map((item) => {
                      const active = item.match
                        ? item.match(router.pathname)
                        : router.pathname === item.href ||
                          router.pathname.startsWith(`${item.href}/`)
                      return (
                        <NavItem
                          key={item.href}
                          href={item.href}
                          icon={item.icon}
                          label={item.label}
                          active={active}
                          collapsed={iconOnly}
                          onNavigate={closeMobile}
                        />
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="pt-6 pb-2 px-3">
                <p
                  className={cn(
                    'text-[10px] font-semibold text-muted-foreground uppercase tracking-wider',
                    iconOnly ? 'hidden' : 'block'
                  )}
                >
                  {t('nav.payments')}
                </p>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setPaymentsOpen(!paymentsOpen)}
                  className={cn(
                    'w-full flex items-center justify-between px-3 py-2 text-xs transition-colors rounded-md text-foreground/80 hover:bg-muted',
                    router.pathname.includes('/payments') &&
                      'text-[#0098e5] font-semibold dark:text-sky-300',
                    iconOnly && 'justify-center'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <CreditCard size={18} />
                    {!iconOnly && <span>{t('nav.payments')}</span>}
                  </div>
                  {!iconOnly && (
                    <ChevronDown
                      size={14}
                      className={cn(
                        'transition-transform duration-200',
                        paymentsOpen && 'rotate-180'
                      )}
                    />
                  )}
                </button>

                {(paymentsOpen || iconOnly) && (
                  <div className={cn('space-y-1 mt-1', !iconOnly && 'pl-4')}>
                    <NavItem
                      href="/payments/transactions"
                      icon={<ArrowLeftRight size={18} />}
                      label={t('nav.transactions')}
                      active={router.pathname === '/payments/transactions'}
                      collapsed={iconOnly}
                      onNavigate={closeMobile}
                    />
                    <NavItem
                      href="/payments/invoices"
                      icon={<FileText size={18} />}
                      label={t('nav.invoices')}
                      active={router.pathname === '/payments/invoices'}
                      collapsed={iconOnly}
                      onNavigate={closeMobile}
                    />
                    <NavItem
                      href="/payments/reporting"
                      icon={<BarChart3 size={18} />}
                      label={t('nav.reporting')}
                      active={router.pathname === '/payments/reporting'}
                      collapsed={iconOnly}
                      onNavigate={closeMobile}
                    />
                    <NavItem
                      href="/payments/requests"
                      icon={<ClipboardList size={18} />}
                      label={t('nav.requests')}
                      active={router.pathname === '/payments/requests'}
                      collapsed={iconOnly}
                      onNavigate={closeMobile}
                    />
                    <NavItem
                      href="/payments/pullpayments"
                      icon={<HandCoins size={18} />}
                      label={t('nav.pullPayments')}
                      active={router.pathname === '/payments/pullpayments'}
                      collapsed={iconOnly}
                      onNavigate={closeMobile}
                    />
                    <NavItem
                      href="/payments/payouts"
                      icon={<Banknote size={18} />}
                      label={t('nav.payouts')}
                      active={router.pathname === '/payments/payouts'}
                      collapsed={iconOnly}
                      onNavigate={closeMobile}
                    />
                  </div>
                )}
              </div>

              <div className="pt-6 pb-2 px-3">
                <p
                  className={cn(
                    'text-[10px] font-semibold text-muted-foreground uppercase tracking-wider',
                    iconOnly ? 'hidden' : 'block'
                  )}
                >
                  {t('nav.plugins')}
                </p>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setPluginsOpen(!pluginsOpen)}
                  className={cn(
                    'w-full flex items-center justify-between px-3 py-2 text-xs transition-colors rounded-md text-foreground/80 hover:bg-muted',
                    router.pathname.includes('/plugins') &&
                      'text-[#0098e5] font-semibold dark:text-sky-300',
                    iconOnly && 'justify-center'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <Puzzle size={18} />
                    {!iconOnly && <span>{t('nav.plugins')}</span>}
                  </div>
                  {!iconOnly && (
                    <ChevronDown
                      size={14}
                      className={cn(
                        'transition-transform duration-200',
                        pluginsOpen && 'rotate-180'
                      )}
                    />
                  )}
                </button>

                {(pluginsOpen || iconOnly) && (
                  <div className={cn('space-y-1 mt-1', !iconOnly && 'pl-4')}>
                    <NavItem
                      href="/plugins/shopify"
                      icon={<ShoppingBag size={18} />}
                      label={t('nav.shopify')}
                      active={router.pathname === '/plugins/shopify'}
                      collapsed={iconOnly}
                      onNavigate={closeMobile}
                    />
                    <NavItem
                      href="/plugins/pointofsale"
                      icon={<StoreIcon size={18} />}
                      label={t('nav.pointOfSale')}
                      active={router.pathname === '/plugins/pointofsale'}
                      collapsed={iconOnly}
                      onNavigate={closeMobile}
                    />
                    <NavItem
                      href="/plugins/paybutton"
                      icon={<MousePointerClick size={18} />}
                      label={t('nav.payButton')}
                      active={router.pathname === '/plugins/paybutton'}
                      collapsed={iconOnly}
                      onNavigate={closeMobile}
                    />
                    <NavItem
                      href="/plugins/crowdfund"
                      icon={<HeartHandshake size={18} />}
                      label={t('nav.crowdfund')}
                      active={router.pathname === '/plugins/crowdfund'}
                      collapsed={iconOnly}
                      onNavigate={closeMobile}
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {isLogin ? (
            <button
              type="button"
              onClick={() => {
                supportChat.openChat()
                closeMobile()
              }}
              className={cn(
                'relative flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
                iconOnly && 'justify-center'
              )}
            >
              <Headset size={18} />
              {!iconOnly && <span>{t('nav.help')}</span>}
              {supportChat.unread > 0 ? (
                <span
                  className={cn(
                    'flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white',
                    iconOnly ? 'absolute right-1 top-1' : 'ml-auto'
                  )}
                >
                  {supportChat.unread > 9 ? '9+' : supportChat.unread}
                </span>
              ) : null}
            </button>
          ) : null}

          {isPlatformAdmin && (
            <>
              <div className="pt-6 pb-2 px-3">
                <p
                  className={cn(
                    'text-[10px] font-semibold text-muted-foreground uppercase tracking-wider',
                    iconOnly ? 'hidden' : 'block'
                  )}
                >
                  Platform Admin
                </p>
              </div>
              <NavItem
                href="/admin/risk"
                icon={<Shield size={18} />}
                label="Address risk"
                active={router.pathname === '/admin/risk'}
                collapsed={iconOnly}
                onNavigate={closeMobile}
              />
              <NavItem
                href="/admin/node-addresses"
                icon={<Shield size={18} />}
                label="Node Addresses"
                active={router.pathname === '/admin/node-addresses'}
                collapsed={iconOnly}
                onNavigate={closeMobile}
              />
              <NavItem
                href="/admin/support"
                icon={<Headset size={18} />}
                label="Support desk"
                active={router.pathname === '/admin/support'}
                collapsed={iconOnly}
                onNavigate={closeMobile}
              />
              <NavItem
                href="/admin/ai"
                icon={<MessageSquare size={18} />}
                label="Platform AI"
                active={router.pathname === '/admin/ai'}
                collapsed={iconOnly}
                onNavigate={closeMobile}
              />
            </>
          )}
        </nav>

        {opts.showCollapse && (
          <div className={cn('px-3 pb-2', iconOnly && 'flex justify-center')}>
            <button
              type="button"
              onClick={() => onCollapsedChange(!collapsed)}
              className="flex items-center gap-2 w-full px-3 py-2 rounded-md text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              title={collapsed ? t('common.expand') : t('common.collapse')}
            >
              {iconOnly ? (
                <PanelLeftOpen className="h-4 w-4 mx-auto" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4" />
                  <span>{t('common.collapse')}</span>
                </>
              )}
            </button>
          </div>
        )}

        <SidebarFooter collapsed={iconOnly} />
      </div>
    )
  }

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden lg:block fixed top-0 left-0 h-full bg-sidebar text-sidebar-foreground border-r border-sidebar-border z-40 transition-all duration-300',
          collapsed ? 'w-[80px]' : 'w-[250px]'
        )}
      >
        {renderNav({ iconOnly: collapsed, showCollapse: true })}
      </aside>

      {/* Mobile drawer backdrop */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-black/40 transition-opacity lg:hidden',
          mobileOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
        onClick={closeMobile}
        aria-hidden={!mobileOpen}
      />

      {/* Mobile drawer */}
      <aside
        className={cn(
          'fixed top-0 left-0 z-50 h-full w-[min(100%,16rem)] bg-sidebar text-sidebar-foreground border-r border-sidebar-border shadow-xl transition-transform duration-200 lg:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        aria-hidden={!mobileOpen}
      >
        <div className="absolute top-3 right-3 z-10">
          <button
            type="button"
            aria-label="Close menu"
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
            onClick={closeMobile}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {renderNav({ iconOnly: false, showCollapse: false })}
      </aside>
    </>
  )
}

export default HomeSidebar
