import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '../..'
import { prisma } from '@/lib/prisma'
import { assertSameOrigin, rateLimit, requirePlatformAdmin } from '@/lib/auth'

/** Support desk: close or reopen a conversation. */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    if (!assertSameOrigin(req, res)) return
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return
    if (!(await rateLimit(req, res, { scope: 'admin-support-status', limit: 120, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const id = Number(req.body?.conversation_id)
    const status = Number(req.body?.status) === 2 ? 2 : 1
    const conversation =
      Number.isSafeInteger(id) && id > 0
        ? await prisma.support_conversations.findFirst({ where: { id, status: 1 } })
        : null
    if (!conversation) {
      return res.status(200).json({ message: 'Conversation not found', result: false, data: null })
    }
    await prisma.support_conversations.update({
      where: { id },
      data: { conversation_status: status, ...(status === 2 ? { awaiting_reply: 2 } : {}) },
    })
    return res.status(200).json({ message: '', result: true, data: { status } })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
