import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

type LoadingBlockProps = {
  label?: string
  className?: string
  compact?: boolean
}

/** Inline loading state for tables, charts, and page sections. */
export function LoadingBlock({
  label = 'Loading…',
  className,
  compact = false,
}: LoadingBlockProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 text-muted-foreground animate-in fade-in-0 zoom-in-95 duration-300',
        compact ? 'py-6' : 'py-16',
        className
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="relative flex h-12 w-12 items-center justify-center">
        <span className="absolute inset-0 rounded-full border-2 border-muted" />
        <span className="absolute inset-0 rounded-full border-2 border-transparent border-t-foreground/70 animate-spin" />
        <Loader2 className={cn('relative animate-spin text-foreground/80', compact ? 'h-4 w-4' : 'h-5 w-5')} />
      </div>
      <p className="text-sm font-medium tracking-wide">{label}</p>
    </div>
  )
}
