import { AI_MAX_REPLY_TOKENS } from './constants'
import { assertSafeAiBaseUrl } from './safe-base-url'

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export type ChatCompletionResult = {
  content: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

function sanitizeProviderError(status: number, body: string): string {
  const clipped = String(body || '').replace(/sk-[a-zA-Z0-9_-]{8,}/g, '[redacted]').slice(0, 180)
  if (status === 401 || status === 403) return 'AI provider rejected the API key'
  if (status === 429) return 'AI provider rate limit reached'
  if (status >= 500) return 'AI provider is unavailable'
  return clipped || `AI provider request failed (${status})`
}

export async function completeChat(params: {
  baseUrl: string
  apiKey: string
  model: string
  messages: ChatMessage[]
  timeoutMs?: number
  maxTokens?: number
}): Promise<ChatCompletionResult> {
  const safe = await assertSafeAiBaseUrl(params.baseUrl)
  if (!safe.ok) throw new Error(safe.message)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 45000)
  try {
    const resp = await fetch(`${safe.url}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: params.model,
        messages: params.messages,
        temperature: 0.2,
        max_tokens: params.maxTokens ?? AI_MAX_REPLY_TOKENS,
      }),
      signal: controller.signal,
    })
    const text = await resp.text()
    if (!resp.ok) {
      throw new Error(sanitizeProviderError(resp.status, text))
    }
    let json: any
    try {
      json = JSON.parse(text)
    } catch {
      throw new Error('AI provider returned invalid JSON')
    }
    const content = String(json?.choices?.[0]?.message?.content || '').trim()
    if (!content) throw new Error('AI provider returned an empty reply')
    const usage = json?.usage || {}
    const promptTokens = Number(usage.prompt_tokens || 0) || 0
    const completionTokens = Number(usage.completion_tokens || 0) || 0
    const totalTokens = Number(usage.total_tokens || promptTokens + completionTokens) || 0
    return { content, promptTokens, completionTokens, totalTokens }
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('AI provider timed out')
    throw e
  } finally {
    clearTimeout(timer)
  }
}

export const ASSISTANT_SYSTEM_PROMPT = `You are the CryptoPayServer merchant operations assistant.
You only explain invoice, escrow, webhook, and address-risk status from the JSON context.
You cannot sign transactions, send funds, sweep deposits, release or refund escrow, change settings, or export keys.
Never ask for a mnemonic, private key, wallet password, or API secret.
If the context lacks the requested invoice, say so.
Keep answers concise and operational. Reply in the merchant's language when possible.`

export const SUPPORT_DRAFT_SYSTEM_PROMPT = `You draft CryptoPayServer support replies for a human agent.
Use the conversation and invoice JSON only.
Explain underpayment, expiry, wrong network, and refund paths in plain language.
Never promise that funds will be released, refunded, or paid out.
Never ask for a mnemonic, private key, or wallet password.
Write only the reply text the agent can edit. Match the visitor's language when possible.`

export const REPORT_SUMMARY_SYSTEM_PROMPT = `You summarize a CryptoPayServer merchant report from aggregated JSON.
Cover settled volume, unsettled or expired invoices, escrow holds, AML holds, payout backlog, and any chain that looks unusual.
Do not invent numbers that are not in the context.
Keep it short and operational. Reply in the merchant's language when possible.`

export const RISK_ASSIST_SYSTEM_PROMPT = `You help a CryptoPayServer platform admin review an address-risk hold.
Summarize the hit reason, related invoices, and whether the evidence supports keeping the hold or allowing the payment.
Give a recommendation: allow, keep reviewing, or reject.
You cannot approve or reject the payment. The admin must click Allow or Reject.`

export const TROUBLESHOOT_SYSTEM_PROMPT = `You help a CryptoPayServer merchant or self-hoster diagnose setup problems.
Use the health, webhook, and invoice JSON.
Give ordered checks for database, worker, Blockscan, SMTP, and failed webhooks.
Do not ask for secrets. Do not claim a component is healthy unless the context says so.`
