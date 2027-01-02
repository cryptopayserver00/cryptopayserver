const SENSITIVE_KEY =
  /(password|mnemonic|private[_-]?key|secret|api[_-]?key|token|seed|macaroon|rune|signature|wif|xprv)/i

export function maskEmail(email: string | null | undefined): string {
  const raw = String(email || '').trim()
  if (!raw) return ''
  const at = raw.indexOf('@')
  if (at <= 0) return '***'
  const name = raw.slice(0, at)
  const domain = raw.slice(at + 1)
  const shown = name.slice(0, 1)
  return `${shown}***@${domain}`
}

export function redactSensitiveText(value: string, max = 400): string {
  let text = String(value || '')
  text = text.replace(
    /\b(mnemonic|seed phrase|private key|wallet password)\b[^\n]{0,80}/gi,
    '[redacted]'
  )
  text = text.replace(/\b(xprv|xprv[1-9A-HJ-NP-Za-km-z]{20,})\b/g, '[redacted]')
  if (text.length > max) return `${text.slice(0, max)}…`
  return text
}

export function redactUnknown(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[truncated]'
  if (value == null) return value
  if (typeof value === 'string') return redactSensitiveText(value, 240)
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => redactUnknown(item, depth + 1))
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY.test(key)) {
        out[key] = '[redacted]'
        continue
      }
      out[key] = redactUnknown(raw, depth + 1)
    }
    return out
  }
  return String(value)
}

export function parseAndRedactJson(raw: string | null | undefined): unknown {
  if (!raw) return null
  try {
    return redactUnknown(JSON.parse(raw))
  } catch {
    return redactSensitiveText(raw, 240)
  }
}

export function looksLikeSecretPrompt(question: string): boolean {
  return /(mnemonic|seed phrase|private key|wallet password|xprv)/i.test(question)
}
