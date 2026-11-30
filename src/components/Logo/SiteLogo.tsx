import Link from 'next/link'
import { LogoMark } from '@/components/Logo/LogoMark'
import { cn } from '@/lib/utils'

type SiteLogoProps = {
  collapsed?: boolean
  className?: string
  href?: string
  /** Compact sidebar label vs full product name. */
  wordmark?: 'CryptoPay' | 'CryptoPayServer'
  size?: 'sm' | 'md' | 'lg'
  /** Use Instrument Serif / display weight when parent already loads it. */
  displayWordmark?: boolean
}

const MARK_SIZE = {
  sm: 28,
  md: 32,
  lg: 40,
} as const

export function SiteLogo({
  collapsed = false,
  className,
  href = '/',
  wordmark = 'CryptoPay',
  size = 'md',
  displayWordmark = false,
}: SiteLogoProps) {
  const markPx = MARK_SIZE[size]

  return (
    <Link
      href={href}
      className={cn(
        'group inline-flex max-w-full items-center rounded-xl outline-none',
        'focus-visible:ring-2 focus-visible:ring-teal-700/40 focus-visible:ring-offset-2',
        collapsed ? 'justify-center gap-0' : 'gap-2.5',
        className
      )}
      aria-label="CryptoPayServer home"
    >
      <span
        className={cn(
          'relative inline-flex shrink-0 overflow-hidden rounded-[9px]',
          'shadow-[0_1px_2px_rgb(15_23_42/0.08),0_4px_10px_-4px_rgb(15_118_110/0.35)]',
          'transition-transform duration-200 group-hover:scale-[1.03]'
        )}
      >
        <LogoMark size={markPx} />
      </span>

      {!collapsed ? (
        <span className="min-w-0 leading-none">
          {wordmark === 'CryptoPayServer' ? (
            <span
              className={cn(
                'block truncate text-slate-900 dark:text-foreground',
                size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-[15px]' : 'text-base',
                displayWordmark ? 'tracking-tight' : 'font-semibold tracking-tight'
              )}
              style={
                displayWordmark
                  ? { fontFamily: 'var(--font-cps-display), ui-serif, Georgia, serif' }
                  : undefined
              }
            >
              CryptoPay
              <span
                className={cn(
                  displayWordmark
                    ? 'text-slate-900 dark:text-foreground'
                    : 'font-semibold text-teal-800 dark:text-teal-300'
                )}
              >
                Server
              </span>
            </span>
          ) : (
            <span
              className={cn(
                'block truncate tracking-tight text-slate-900 dark:text-foreground',
                size === 'lg' ? 'text-xl font-semibold' : 'text-[15px] font-semibold'
              )}
            >
              Crypto
              <span className="text-teal-800 dark:text-teal-300">Pay</span>
            </span>
          )}
        </span>
      ) : null}
    </Link>
  )
}
