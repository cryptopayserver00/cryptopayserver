#!/usr/bin/env node
/**
 * Quick check: node --env-file=.env scripts/test-telegram.mjs
 */
const token = String(process.env.TELEGRAM_INFORM_BOT_TOKEN || '').trim()
const chatId = String(process.env.TELEGRAM_INFORM_CHANNEL_ID || '').trim()

if (!token || !chatId) {
  console.error('Missing TELEGRAM_INFORM_BOT_TOKEN or TELEGRAM_INFORM_CHANNEL_ID in .env')
  process.exit(1)
}

const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    chat_id: chatId,
    text: `CPS telegram test @ ${new Date().toISOString()}`,
    disable_web_page_preview: true,
  }),
})
const body = await res.json()
console.log(JSON.stringify(body, null, 2))
process.exit(body.ok ? 0 : 1)
