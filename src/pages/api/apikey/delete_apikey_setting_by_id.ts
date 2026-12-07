import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { forbidden, rateLimit, requireAuth } from '@/lib/auth'
import { notifyAccountSecurity } from '@/lib/notifications/notify'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.PUT) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const session = await requireAuth(req, res)
    if (!session) return

    if (
      !(await rateLimit(req, res, {
        scope: `delete-apikey:${session.userId}`,
        limit: 30,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const id = Number(req.body.id)
    if (!id) {
      return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    }

    const existing = await prisma.api_key_settings.findFirst({
      where: { id, user_id: session.userId, status: 1 },
      select: { id: true, store_id: true, label: true },
    })
    if (!existing) {
      return forbidden(res)
    }

    await prisma.api_key_settings.update({
      data: {
        status: 2,
      },
      where: {
        id: id,
        user_id: session.userId,
        status: 1,
      },
    })

    await notifyAccountSecurity(
      session.userId,
      `API key revoked: ${new Date().toLocaleString()}`,
      '/account?tab=apikeys'
    )

    await writeOperationLog({
      storeId: existing.store_id,
      actorUserId: session.userId,
      actorEmail: await resolveActorEmail(session.userId),
      action: AUDIT_ACTION.API_KEY_DELETE,
      category: AUDIT_CATEGORY.ACCESS,
      resourceType: 'api_key',
      resourceId: existing.id,
      summary: `API key revoked${existing.label ? `: ${existing.label}` : ''}`,
      metadata: { label: existing.label || null },
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: null,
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
