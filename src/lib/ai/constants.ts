export const AI_FLAG = {
  On: 1,
  Off: 2,
} as const

export const AI_KEY_MODE = {
  Platform: 'platform',
  Byok: 'byok',
} as const

export type AiKeyMode = (typeof AI_KEY_MODE)[keyof typeof AI_KEY_MODE]

export const AI_PROVIDER = {
  OpenAiCompatible: 'openai_compatible',
} as const

export type AiProvider = (typeof AI_PROVIDER)[keyof typeof AI_PROVIDER]

export const AI_PLAN_NONE = 'none'

export const AI_DEFAULT_BASE_URL = 'https://api.openai.com/v1'
export const AI_DEFAULT_MODEL = 'gpt-4o-mini'

export const AI_DEFAULT_MONTHLY_REQUEST_LIMIT = 200
export const AI_DEFAULT_MONTHLY_TOKEN_LIMIT = 200000

export const AI_MAX_QUESTION_CHARS = 2000
export const AI_MAX_HISTORY_MESSAGES = 6
export const AI_MAX_REPLY_TOKENS = 800

export function isAiOn(value: number | null | undefined): boolean {
  return Number(value) === AI_FLAG.On
}

export function normalizeAiFlag(value: unknown, fallback: number = AI_FLAG.Off): number {
  if (value === true || value === 1 || value === '1' || value === 'true') return AI_FLAG.On
  if (value === false || value === 2 || value === '2' || value === 'false') return AI_FLAG.Off
  const n = Number(value)
  return n === AI_FLAG.On || n === AI_FLAG.Off ? n : fallback
}

export function normalizeAiKeyMode(value: unknown): AiKeyMode {
  return String(value || '') === AI_KEY_MODE.Byok ? AI_KEY_MODE.Byok : AI_KEY_MODE.Platform
}

export function normalizeAiProvider(value: unknown): AiProvider {
  return AI_PROVIDER.OpenAiCompatible
}

export function normalizeAiModel(value: unknown, fallback = AI_DEFAULT_MODEL): string {
  const model = String(value || '').trim().slice(0, 128)
  return model || fallback
}

export function normalizeAiBaseUrl(value: unknown, fallback = AI_DEFAULT_BASE_URL): string {
  const raw = String(value || '').trim().replace(/\/+$/, '')
  return raw || fallback
}

export function normalizePlanCode(value: unknown): string {
  const code = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32)
  return code || AI_PLAN_NONE
}

export function normalizeQuotaLimit(value: unknown, fallback = 0): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return fallback
  return Math.min(Math.floor(n), 10_000_000)
}

export function maskSecretTail(value: string): string {
  const raw = String(value || '')
  if (!raw) return ''
  if (raw.length <= 4) return '••••'
  return `••••${raw.slice(-4)}`
}

export function currentUsagePeriod(now = new Date()): string {
  const y = now.getUTCFullYear()
  const m = String(now.getUTCMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}
