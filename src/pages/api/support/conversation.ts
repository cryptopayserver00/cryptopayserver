import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit } from '@/lib/auth'
import {
  countUnreadForVisitor,
  findVisitorConversation,
  listSupportMessages,
  resolveSupportVisitor,
} from '@/lib/support/chat'

/** Visitor view of their own support conversation (creates nothing). */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    if (!(await rateLimit(req, res, { scope: 'support-conversation', limit: 240, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const visitor = await resolveSupportVisitor(req, res, { createGuest: false })
    const conversation = await findVisitorConversation(visitor)
    if (!conversation) {
      return res.status(200).json({
        message: '',
        result: true,
        data: { conversation: null, messages: [], unread: 0, loggedIn: Boolean(visitor.userId) },
      })
    }

    const after = Number(req.query.after || 0)
    const messages = await listSupportMessages(conversation.id, Number.isSafeInteger(after) && after > 0 ? after : 0)
    return res.status(200).json({
      message: '',
      result: true,
      data: {
        conversation: {
          id: conversation.id,
          status: conversation.conversation_status,
          name: conversation.visitor_name,
          email: conversation.visitor_email,
        },
        messages,
        unread: await countUnreadForVisitor(conversation),
        loggedIn: Boolean(visitor.userId),
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
