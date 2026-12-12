import { getRedisClient } from '@/lib/redis'
import { EMAIL_VERIFY_MAX_AGE_SECONDS, PASSWORD_RESET_MAX_AGE_SECONDS } from './constants'

const usedJtis = new Map<string, number>()

function pruneMemory(now = Date.now()): void {
  for (const [jti, exp] of usedJtis) {
    if (exp <= now) usedJtis.delete(jti)
  }
}

async function consumeOneTimeJti(
  scope: string,
  jti: string,
  ttlSeconds: number
): Promise<boolean> {
  const id = String(jti || '').trim()
  if (!id) return false

  const redis = await getRedisClient()
  if (redis) {
    try {
      // SET NX + EX — succeeds only the first time.
      const result = await redis.set(`${scope}:jti:${id}`, '1', 'EX', ttlSeconds, 'NX')
      return result === 'OK'
    } catch (e) {
      console.error(`[${scope}-jti] Redis error, falling back to memory:`, e)
    }
  }

  pruneMemory()
  const key = `${scope}:${id}`
  const now = Date.now()
  if (usedJtis.has(key)) return false
  usedJtis.set(key, now + ttlSeconds * 1000)
  return true
}

/**
 * Mark a password-reset jti as consumed (one-time use).
 * Returns false if the jti was already used.
 */
export async function consumePasswordResetJti(
  jti: string,
  ttlSeconds = PASSWORD_RESET_MAX_AGE_SECONDS
): Promise<boolean> {
  return consumeOneTimeJti('pwdreset', jti, ttlSeconds)
}

/** Mark an email-verify jti as consumed (one-time use). */
export async function consumeEmailVerifyJti(
  jti: string,
  ttlSeconds = EMAIL_VERIFY_MAX_AGE_SECONDS
): Promise<boolean> {
  return consumeOneTimeJti('emailverify', jti, ttlSeconds)
}

/** Test helper */
export function clearPasswordResetJtis(): void {
  usedJtis.clear()
}
