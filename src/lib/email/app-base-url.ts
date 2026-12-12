/** Public app origin used in transactional email links. */
export function resolveAppBaseUrl(): string | null {
  const raw = (process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim()
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.origin + (url.pathname.replace(/\/$/, '') || '')
  } catch {
    return null
  }
}
