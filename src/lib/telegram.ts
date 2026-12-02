/**
 * Optional system Telegram channel for ops (register / login).
 * No-op when TELEGRAM_INFORM_BOT_TOKEN or TELEGRAM_INFORM_CHANNEL_ID is unset.
 *
 * Restart `yarn dev` after editing `.env`.
 *
 * Node's global `fetch` ignores HTTP(S)_PROXY. We use undici's EnvHttpProxyAgent so
 * HTTPS_PROXY / HTTP_PROXY from `.env` (or the process environment) are honored —
 * required when api.telegram.org is only reachable via a local proxy.
 */

import { EnvHttpProxyAgent, fetch as undiciFetch } from 'undici'

const TG_API = 'https://api.telegram.org'
const proxyAgent = new EnvHttpProxyAgent()

function readEnv(name: string): string {
  return String((process.env as Record<string, string | undefined>)[name] || '').trim()
}

function truncate(message: string, max = 3900): string {
  if (message.length <= max) return message
  return `${message.slice(0, max - 1)}…`
}

function telegramConfig(): { token: string; chatId: string } | null {
  const token = readEnv('TELEGRAM_INFORM_BOT_TOKEN')
  const chatId = readEnv('TELEGRAM_INFORM_CHANNEL_ID')
  if (!token || !chatId) return null
  return { token, chatId }
}

/** Send an ops message and wait for Telegram's response. Never throws. */
export async function informTelegram(message: string): Promise<boolean> {
  const cfg = telegramConfig()
  if (!cfg) {
    console.warn(
      '[telegram] skipped: TELEGRAM_INFORM_BOT_TOKEN / TELEGRAM_INFORM_CHANNEL_ID missing (restart yarn dev after editing .env)'
    )
    return false
  }
  if (!message.trim()) return false

  const text = truncate(message.trim())
  try {
    const res = await undiciFetch(`${TG_API}/bot${cfg.token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: cfg.chatId,
        text,
        disable_web_page_preview: true,
      }),
      dispatcher: proxyAgent,
    })
    const body = (await res.json().catch(() => null)) as {
      ok?: boolean
      description?: string
    } | null
    if (!res.ok || !body?.ok) {
      console.error(
        '[telegram] sendMessage failed:',
        body?.description || `${res.status} ${res.statusText}`
      )
      return false
    }
    console.info('[telegram] sent:', text.split('\n')[0])
    return true
  } catch (err) {
    console.error(
      '[telegram] inform send failed:',
      err,
      '(if Telegram is blocked, set HTTPS_PROXY in .env and restart)'
    )
    return false
  }
}

export async function tgNewUserRegistered(email: string): Promise<boolean> {
  return informTelegram(`👤 CPS new user registered\n${String(email || '').trim()}`)
}

export async function tgUserLogin(email: string, via = 'password'): Promise<boolean> {
  return informTelegram(`🔐 CPS user login (${via})\n${String(email || '').trim()}`)
}
