import { OmitMiddleString } from '@/utils/strings'

/** Placeholder used when Hide Sensitive Info is enabled. */
export const SENSITIVE_MASK = '••••••'
export const SENSITIVE_ADDRESS_MASK = '••••••••••••••••'
export const SENSITIVE_EMAIL_MASK = '••••@••••••'

export function maskSensitiveAmount(
  value: string | number | null | undefined,
  hide: boolean
): string {
  if (hide) return SENSITIVE_MASK
  if (value == null || value === '') return ''
  return String(value)
}

export function maskSensitiveAddress(
  address: string | null | undefined,
  hide: boolean,
  hideLength = 6
): string {
  if (!address) return ''
  if (hide) return SENSITIVE_ADDRESS_MASK
  return OmitMiddleString(address, hideLength)
}

export function maskSensitiveEmail(email: string | null | undefined, hide: boolean): string {
  if (!email) return ''
  if (!hide) return email
  const at = email.indexOf('@')
  if (at <= 0) return SENSITIVE_EMAIL_MASK
  const name = email.slice(0, at)
  const domain = email.slice(at + 1)
  const nameMask = name.length <= 1 ? '•' : `${name[0]}•••`
  const domainMask = domain.includes('.')
    ? `•••.${domain.split('.').pop()}`
    : '••••••'
  return `${nameMask}@${domainMask}`
}

export function maskSensitiveText(
  value: string | null | undefined,
  hide: boolean,
  visible = 4
): string {
  if (!value) return ''
  if (!hide) return value
  if (value.length <= visible * 2) return SENSITIVE_MASK
  return OmitMiddleString(value, Math.min(visible, 4))
}
