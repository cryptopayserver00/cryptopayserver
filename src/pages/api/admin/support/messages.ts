import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '../..'
import { prisma } from '@/lib/prisma'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { listSupportMessages } from '@/lib/support/chat'

/** Support desk: conversation details and messages (marks visitor messages read). */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return
    if (!(await rateLimit(req, res, { scope: 'admin-support-messages', limit: 600, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const id = Number(req.query.id)
    const conversation =
      Number.isSafeInteger(id) && id > 0
        ? await prisma.support_conversations.findFirst({ where: { id, status: 1 } })
        : null
    if (!conversation) {
      return res.status(200).json({ message: 'Conversation not found', result: false, data: null })
    }

    const after = Number(req.query.after || 0)
    const messages = await listSupportMessages(conversation.id, Number.isSafeInteger(after) && after > 0 ? after : 0)
    const lastVisitor = [...messages].reverse().find((m) => m.sender === 'visitor')
    if (lastVisitor && lastVisitor.id > conversation.admin_last_read_id) {
      await prisma.support_conversations.update({
        where: { id: conversation.id },
        data: { admin_last_read_id: lastVisitor.id },
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        conversation: {
          id: conversation.id,
          name: conversation.visitor_name,
          email: conversation.visitor_email,
          userId: conversation.user_id,
          status: conversation.conversation_status,
          pageUrl: conversation.page_url,
          userAgent: conversation.user_agent,
          ip: conversation.ip,
          createdAt: conversation.created_at,
          visitorLastReadId: conversation.visitor_last_read_id,
        },
        messages,
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
