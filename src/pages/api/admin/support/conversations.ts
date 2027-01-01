import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '../..'
import { prisma } from '@/lib/prisma'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { countUnreadForAdmin } from '@/lib/support/chat'

/** Support desk: list visitor conversations, most recent first. */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return
    if (!(await rateLimit(req, res, { scope: 'admin-support-list', limit: 300, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const filter = String(req.query.filter || 'all')
    const q = String(req.query.q || '').trim().slice(0, 100)
    const where = {
      status: 1,
      ...(filter === 'open' ? { conversation_status: 1 } : {}),
      ...(filter === 'closed' ? { conversation_status: 2 } : {}),
      ...(filter === 'waiting' ? { awaiting_reply: 1, conversation_status: 1 } : {}),
      ...(q
        ? {
            OR: [
              { visitor_name: { contains: q } },
              { visitor_email: { contains: q } },
              { last_message_preview: { contains: q } },
            ],
          }
        : {}),
    }

    const rows = await prisma.support_conversations.findMany({
      where,
      orderBy: [{ awaiting_reply: 'asc' }, { last_message_at: 'desc' }],
      take: 200,
    })
    const conversations = await Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        name: row.visitor_name,
        email: row.visitor_email,
        userId: row.user_id,
        status: row.conversation_status,
        awaitingReply: row.awaiting_reply === 1,
        preview: row.last_message_preview,
        lastMessageAt: row.last_message_at,
        createdAt: row.created_at,
        unread: await countUnreadForAdmin(row.id, row.admin_last_read_id),
      }))
    )
    const waiting = await prisma.support_conversations.count({
      where: { status: 1, conversation_status: 1, awaiting_reply: 1 },
    })
    return res.status(200).json({ message: '', result: true, data: { conversations, waiting } })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
