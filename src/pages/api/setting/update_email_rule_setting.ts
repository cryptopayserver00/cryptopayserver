import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import {
  rateLimit,
  forbidden,
  getStoreAccess,
  requireAuth,
  STORE_PERMISSION,
  storeAccessHasPermission,
} from '@/lib/auth'
import { EMAIL_RULE_TIGGER_DATAS } from '@/packages/constants'

const ALLOWED_TRIGGERS = new Set(EMAIL_RULE_TIGGER_DATAS.map((t) => t.id))

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.PUT) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const session = await requireAuth(req, res)
    if (!session) return

    if (!(await rateLimit(req, res, { scope: `update_email_rule_setting:${session.userId}`, limit: 60, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const id = Number(req.body.id)
    if (!id) {
      return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    }
    const owned = await prisma.email_rule_settings.findFirst({
      where: { id, status: 1 },
      select: { id: true, store_id: true },
    })
    if (!owned) {
      return forbidden(res)
    }

    const access = await getStoreAccess(owned.store_id, session.userId)
    if (!access || !storeAccessHasPermission(access, STORE_PERMISSION.ModifyStores)) {
      return forbidden(res, 'Insufficient store permission')
    }

    let updateData: { [key: string]: any } = {}

    if (req.body.trigger) {
      const trigger = Number(req.body.trigger)
      if (!Number.isInteger(trigger) || !ALLOWED_TRIGGERS.has(trigger)) {
        return res.status(200).json({ message: 'Invalid trigger', result: false, data: null })
      }
      updateData.trigger = trigger
    }
    if (req.body.recipients) updateData.recipients = req.body.recipients
    if (req.body.show_send_to_buyer)
      updateData.show_send_to_buyer = Number(req.body.show_send_to_buyer)
    if (req.body.subject) updateData.subject = req.body.subject
    if (req.body.body) updateData.body = req.body.body

    await prisma.email_rule_settings.update({
      data: updateData,
      where: {
        id: owned.id,
        user_id: access.ownerUserId,
        status: 1,
      },
    })

    return res.status(200).json({ message: '', result: true, data: null })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
