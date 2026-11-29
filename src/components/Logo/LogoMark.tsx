import { cn } from '@/lib/utils'

type LogoMarkProps = {
  className?: string
  /** Pixel size of the square mark. */
  size?: number
  title?: string
}

/**
 * CryptoPay mark: open coin arc (C) + payment node.
 * Tuned to stay crisp at 20–40px (sidebar / favicon scale).
 */
export function LogoMark({ className, size = 32, title = 'CryptoPayServer' }: LogoMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', className)}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      <rect width="32" height="32" rx="8" fill="#0F766E" />
      {/* Soft inner highlight for depth without glow clutter */}
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="7"
        stroke="white"
        strokeOpacity="0.12"
        strokeWidth="1"
      />
      {/* Open C / coin edge */}
      <path
        d="M22.4 9.6a8.15 8.15 0 1 0 0 12.8"
        stroke="white"
        strokeWidth="2.75"
        strokeLinecap="round"
      />
      {/* Payment node */}
      <circle cx="23.6" cy="16" r="2.35" fill="white" />
      {/* Invoice ticks — reads as “pay / settle” at a glance */}
      <path
        d="M11.2 13.4h5.2M11.2 16h4.1M11.2 18.6h5.2"
        stroke="white"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeOpacity="0.92"
      />
    </svg>
  )
}

export default LogoMark
