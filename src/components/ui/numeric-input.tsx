import * as React from 'react'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { SanitizeAmountInput } from '@/utils/number'

export type NumericInputProps = Omit<
  React.ComponentProps<'input'>,
  'type' | 'value' | 'onChange' | 'inputMode'
> & {
  value: string
  onValueChange: (value: string) => void
  /** 0 = integers only. Default 18 (crypto). Use 2 for fiat amounts. */
  maxDecimals?: number
}

/**
 * Text input for amounts / numeric settings.
 * Keeps string state so clearing "0" and typing "12." work (unlike type="number" + Number()).
 */
export function NumericInput({
  value,
  onValueChange,
  maxDecimals = 18,
  className,
  ...props
}: NumericInputProps) {
  return (
    <Input
      {...props}
      type="text"
      inputMode={maxDecimals <= 0 ? 'numeric' : 'decimal'}
      autoComplete="off"
      value={value}
      onChange={(e) => onValueChange(SanitizeAmountInput(e.target.value, maxDecimals))}
      className={cn(className)}
    />
  )
}

export { SanitizeAmountInput }
