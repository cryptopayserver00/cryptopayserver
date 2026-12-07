import type { NextApiRequest } from 'next'
import { prisma } from '@/lib/prisma'
import { getClientIp } from '@/lib/auth/rate-limit'
import type { AuditAction, AuditCategory, AuditOutcome } from '@/packages/constants/audit'
import { AUDIT_OUTCOME } from '@/packages/constants/audit'

export type WriteOperationLogInput = {
  storeId: number
  actorUserId?: number | null
  actorEmail?: string | null
  action: AuditAction | string
  category: AuditCategory | string
  resourceType?: string | null
  resourceId?: string | number | null
  outcome?: AuditOutcome | string
  summary?: string | null
  metadata?: Record<string, unknown> | null
  req?: NextApiRequest | null
  ip?: string | null
  userAgent?: string | null
}

const SENSITIVE_KEY =
  /(password|mnemonic|private[_-]?key|secret|api[_-]?key|token|seed|macaroon|rune)/i

function scrubMetadata(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[truncated]'
  if (value == null) return value
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => scrubMetadata(item, depth + 1))
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY.test(key)) {
        out[key] = '[redacted]'
        continue
      }
      out[key] = scrubMetadata(raw, depth + 1)
    }
    return out
  }
  if (typeof value === 'string' && value.length > 500) {
    return `${value.slice(0, 500)}…`
  }
  return value
}

/**
 * Persist a store-scoped audit event. Never throws to callers —
 * audit failure must not break the primary business action.
 */
export async function writeOperationLog(input: WriteOperationLogInput): Promise<void> {
  try {
    const storeId = Number(input.storeId)
    if (!storeId) return

    const ip =
      input.ip ??
      (input.req ? getClientIp(input.req) : null) ??
      null
    const userAgent =
      input.userAgent ??
      (input.req
        ? String(input.req.headers['user-agent'] || '').slice(0, 512) || null
        : null)

    let metadataJson: string | null = null
    if (input.metadata && typeof input.metadata === 'object') {
      try {
        metadataJson = JSON.stringify(scrubMetadata(input.metadata))
      } catch {
        metadataJson = null
      }
    }

    await prisma.operation_audit_logs.create({
      data: {
        store_id: storeId,
        actor_user_id: input.actorUserId ?? null,
        actor_email: input.actorEmail ? String(input.actorEmail).slice(0, 255) : null,
        action: String(input.action).slice(0, 128),
        category: String(input.category).slice(0, 32),
        resource_type: input.resourceType ? String(input.resourceType).slice(0, 64) : null,
        resource_id:
          input.resourceId != null && String(input.resourceId) !== ''
            ? String(input.resourceId).slice(0, 128)
            : null,
        outcome: String(input.outcome || AUDIT_OUTCOME.SUCCESS).slice(0, 16),
        ip: ip ? String(ip).slice(0, 64) : null,
        user_agent: userAgent,
        summary: input.summary ? String(input.summary).slice(0, 512) : null,
        metadata: metadataJson,
        status: 1,
      },
    })
  } catch (e) {
    console.error('[audit] writeOperationLog failed', e)
  }
}

/** Resolve actor email for audit rows (best-effort). */
export async function resolveActorEmail(userId: number | null | undefined): Promise<string | null> {
  if (!userId) return null
  try {
    const user = await prisma.users.findFirst({
      where: { id: userId, status: 1 },
      select: { email: true },
    })
    return user?.email || null
  } catch {
    return null
  }
}
