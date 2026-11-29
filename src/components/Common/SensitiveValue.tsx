import { cn } from '@/lib/utils'
import { useHideSensitiveInfo } from '@/hooks/useHideSensitiveInfo'

type SensitiveKind = 'amount' | 'address' | 'email' | 'text'

type Props = {
  value: string | number | null | undefined
  kind?: SensitiveKind
  /** For address/text truncation when not hidden. */
  visibleChars?: number
  prefix?: string
  suffix?: string
  className?: string
  title?: string
}

/**
 * Renders a value that becomes a mask when "Hide Sensitive Info" is enabled.
 */
export function SensitiveValue({
  value,
  kind = 'text',
  visibleChars = 6,
  prefix = '',
  suffix = '',
  className,
  title,
}: Props) {
  const { hideSensitiveInfo, amount, address, email, text } = useHideSensitiveInfo()

  let display = ''
  switch (kind) {
    case 'amount':
      display = amount(value)
      break
    case 'address':
      display = address(value == null ? '' : String(value), visibleChars)
      break
    case 'email':
      display = email(value == null ? '' : String(value))
      break
    default:
      display = text(value == null ? '' : String(value), visibleChars)
  }

  const masked = hideSensitiveInfo
  return (
    <span
      className={cn(masked && 'select-none tracking-wide text-muted-foreground', className)}
      title={masked ? 'Hidden by privacy setting' : title}
      aria-label={masked ? 'Hidden sensitive value' : undefined}
    >
      {masked ? display : `${prefix}${display}${suffix}`}
    </span>
  )
}

export default SensitiveValue
