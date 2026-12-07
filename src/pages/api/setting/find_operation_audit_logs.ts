import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import {
  AUDIT_ACTION_LABELS,
  AUDIT_CATEGORY,
  AUDIT_CATEGORY_LABELS,
} from '@/packages/constants'

const ALLOWED_CATEGORIES = new Set(Object.values(AUDIT_CATEGORY))

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    // Audit trail includes key/role/payout events — require store modify permission.
    const access = await requireStorePermission(
      req,
      res,
      req.query.store_id,
      STORE_PERMISSION.ModifyStores,
      req.query.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: 'rl-find_operation_audit_logs',
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const { storeId } = access
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(50, Math.max(1, Number(req.query.page_size) || 20))
    const category = String(req.query.category || '').trim().toLowerCase()
    const action = String(req.query.action || '').trim()
    const actor = String(req.query.actor || '').trim().toLowerCase()

    const where: Record<string, unknown> = {
      store_id: storeId,
      status: 1,
    }
    if (ALLOWED_CATEGORIES.has(category as (typeof AUDIT_CATEGORY)[keyof typeof AUDIT_CATEGORY])) {
      where.category = category
    }
    if (action) {
      where.action = action.slice(0, 128)
    }
    if (actor) {
      where.OR = [
        { actor_email: { contains: actor } },
        ...(Number.isFinite(Number(actor)) && Number(actor) > 0
          ? [{ actor_user_id: Number(actor) }]
          : []),
      ]
    }

    const [total, rows] = await Promise.all([
      prisma.operation_audit_logs.count({ where }),
      prisma.operation_audit_logs.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          store_id: true,
          actor_user_id: true,
          actor_email: true,
          action: true,
          category: true,
          resource_type: true,
          resource_id: true,
          outcome: true,
          ip: true,
          summary: true,
          metadata: true,
          created_at: true,
        },
      }),
    ])

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        total,
        page,
        pageSize,
        items: rows.map((row) => {
          let metadata: unknown = null
          if (row.metadata) {
            try {
              metadata = JSON.parse(row.metadata)
            } catch {
              metadata = null
            }
          }
          return {
            id: row.id,
            storeId: row.store_id,
            actorUserId: row.actor_user_id,
            actorEmail: row.actor_email,
            action: row.action,
            actionLabel: AUDIT_ACTION_LABELS[row.action] || row.action,
            category: row.category,
            categoryLabel: AUDIT_CATEGORY_LABELS[row.category] || row.category,
            resourceType: row.resource_type,
            resourceId: row.resource_id,
            outcome: row.outcome,
            ip: row.ip,
            summary: row.summary,
            metadata,
            createdAt: row.created_at,
          }
        }),
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
