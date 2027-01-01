import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { assertSameOrigin, rateLimit } from '@/lib/auth'
import { findVisitorConversation, resolveSupportVisitor } from '@/lib/support/chat'

/** Mark the visitor's conversation as read up to a message id. */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    if (!assertSameOrigin(req, res)) return
    if (!(await rateLimit(req, res, { scope: 'support-read', limit: 240, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const visitor = await resolveSupportVisitor(req, res, { createGuest: false })
    const conversation = await findVisitorConversation(visitor)
    const lastId = Number(req.body?.last_id)
    if (conversation && Number.isSafeInteger(lastId) && lastId > conversation.visitor_last_read_id) {
      await prisma.support_conversations.update({
        where: { id: conversation.id },
        data: { visitor_last_read_id: lastId },
      })
    }
    return res.status(200).json({ message: '', result: true, data: null })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
