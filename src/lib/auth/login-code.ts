import { createHash, randomBytes } from 'crypto'
import { getRedisClient } from '@/lib/redis'

export const LOGIN_CODE_TTL_SECONDS = 120

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const memoryCodes = new Map<string, { userId: number; expiresAt: number; used: boolean }>()
const memoryByUser = new Map<number, string>()

export type LoginCodeRecord = {
  userId: number
  expiresAt: number
  used: boolean
}

function pruneMemory(now = Date.now()): void {
  for (const [hash, rec] of memoryCodes) {
    if (rec.expiresAt <= now) {
      memoryCodes.delete(hash)
      if (memoryByUser.get(rec.userId) === hash) memoryByUser.delete(rec.userId)
    }
  }
}

export function normalizeLoginCode(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}

export function formatLoginCode(code: string): string {
  const normalized = normalizeLoginCode(code)
  if (normalized.length !== 8) return normalized
  return `${normalized.slice(0, 4)}-${normalized.slice(4)}`
}

export function hashLoginCode(code: string): string {
  return createHash('sha256').update(normalizeLoginCode(code)).digest('hex')
}

export function generateLoginCode(): string {
  const bytes = randomBytes(8)
  let out = ''
  for (let i = 0; i < 8; i++) {
    out += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length]
  }
  return out
}

async function deleteCode(hash: string, userId?: number): Promise<void> {
  const redis = await getRedisClient()
  if (redis) {
    try {
      await redis.del(`logincode:${hash}`)
      if (userId) await redis.del(`logincode:user:${userId}`)
      return
    } catch (e) {
      console.error('[login-code] redis delete error:', e)
    }
  }
  memoryCodes.delete(hash)
  if (userId && memoryByUser.get(userId) === hash) memoryByUser.delete(userId)
}

/** Create a one-time login code for an authenticated user. Revokes any previous unused code. */
export async function createLoginCodeForUser(userId: number): Promise<{
  code: string
  expiresAt: number
}> {
  const redis = await getRedisClient()
  const code = generateLoginCode()
  const hash = hashLoginCode(code)
  const expiresAt = Date.now() + LOGIN_CODE_TTL_SECONDS * 1000
  const payload = JSON.stringify({ userId, expiresAt, used: false } satisfies LoginCodeRecord)

  if (redis) {
    try {
      const prev = await redis.get(`logincode:user:${userId}`)
      if (prev) await redis.del(`logincode:${prev}`)
      await redis
        .multi()
        .set(`logincode:${hash}`, payload, 'EX', LOGIN_CODE_TTL_SECONDS)
        .set(`logincode:user:${userId}`, hash, 'EX', LOGIN_CODE_TTL_SECONDS)
        .exec()
      return { code, expiresAt }
    } catch (e) {
      console.error('[login-code] redis create error, falling back to memory:', e)
    }
  }

  pruneMemory()
  const prevHash = memoryByUser.get(userId)
  if (prevHash) memoryCodes.delete(prevHash)
  memoryCodes.set(hash, { userId, expiresAt, used: false })
  memoryByUser.set(userId, hash)
  return { code, expiresAt }
}

export async function getLoginCodeRecord(code: string): Promise<LoginCodeRecord | null> {
  const hash = hashLoginCode(code)
  if (!hash || normalizeLoginCode(code).length !== 8) return null

  const redis = await getRedisClient()
  if (redis) {
    try {
      const raw = await redis.get(`logincode:${hash}`)
      if (!raw) return null
      const parsed = JSON.parse(raw) as LoginCodeRecord
      if (!parsed?.userId || !parsed.expiresAt) return null
      if (parsed.expiresAt <= Date.now()) return null
      return parsed
    } catch (e) {
      console.error('[login-code] redis get error:', e)
    }
  }

  pruneMemory()
  const rec = memoryCodes.get(hash)
  if (!rec || rec.expiresAt <= Date.now()) return null
  return { ...rec }
}

/** Keep a short-lived "used" marker so the issuer device can poll success. */
const USED_MARKER_TTL_SECONDS = 30

/**
 * Atomically consume a pending login code.
 * Returns userId on success, or null if missing/expired/already used.
 */
export async function consumeLoginCode(code: string): Promise<number | null> {
  const normalized = normalizeLoginCode(code)
  if (normalized.length !== 8) return null
  const hash = hashLoginCode(normalized)

  const redis = await getRedisClient()
  if (redis) {
    try {
      // Atomically claim the pending code (one-time under concurrency).
      const raw =
        typeof redis.getdel === 'function'
          ? await redis.getdel(`logincode:${hash}`)
          : await redis.get(`logincode:${hash}`)
      if (!raw) return null
      if (typeof redis.getdel !== 'function') {
        await redis.del(`logincode:${hash}`)
      }

      const parsed = JSON.parse(String(raw)) as LoginCodeRecord
      if (!parsed?.userId || parsed.used || parsed.expiresAt <= Date.now()) return null

      // Short-lived used marker so the issuer device can poll success.
      const usedPayload = JSON.stringify({
        userId: parsed.userId,
        expiresAt: Date.now() + USED_MARKER_TTL_SECONDS * 1000,
        used: true,
      } satisfies LoginCodeRecord)
      await redis.set(`logincode:${hash}`, usedPayload, 'EX', USED_MARKER_TTL_SECONDS)
      await redis.del(`logincode:user:${parsed.userId}`)
      return parsed.userId
    } catch (e) {
      console.error('[login-code] redis consume error:', e)
    }
  }

  pruneMemory()
  const rec = memoryCodes.get(hash)
  if (!rec || rec.used || rec.expiresAt <= Date.now()) return null
  rec.used = true
  rec.expiresAt = Date.now() + USED_MARKER_TTL_SECONDS * 1000
  // Keep the used marker briefly for status polls; drop the user→hash map.
  if (memoryByUser.get(rec.userId) === hash) memoryByUser.delete(rec.userId)
  return rec.userId
}

/** Test helper */
export function clearLoginCodesForTests(): void {
  memoryCodes.clear()
  memoryByUser.clear()
}
