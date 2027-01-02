import { assertSafeHttpUrl } from '@/lib/security/safe-url'

function allowPrivateAiBaseUrl(): boolean {
  return (
    process.env.AI_ALLOW_PRIVATE_BASE_URL === 'true' ||
    process.env.AI_ALLOW_PRIVATE_BASE_URL === '1'
  )
}

/**
 * Merchant / platform AI endpoints are fetched by the CPS server.
 * Reuse the webhook SSRF guard unless a self-hoster explicitly allows private LLMs.
 */
export async function assertSafeAiBaseUrl(
  raw: string
): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '')
  if (!trimmed) return { ok: false, message: 'AI base URL is required' }

  if (allowPrivateAiBaseUrl()) {
    try {
      const url = new URL(trimmed)
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        return { ok: false, message: 'AI base URL must use HTTP or HTTPS' }
      }
      if (url.username || url.password) {
        return { ok: false, message: 'AI base URL must not include credentials' }
      }
      return { ok: true, url: url.toString().replace(/\/+$/, '') }
    } catch {
      return { ok: false, message: 'Invalid AI base URL' }
    }
  }

  const checked = await assertSafeHttpUrl(trimmed, { allowHttp: false, resolveDns: true })
  if (!checked.ok) return checked
  return { ok: true, url: checked.url.toString().replace(/\/+$/, '') }
}
