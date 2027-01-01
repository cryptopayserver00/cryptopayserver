import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '../..'
import { prisma } from '@/lib/prisma'
import { assertSameOrigin, rateLimit, requirePlatformAdmin } from '@/lib/auth'
import {
  appendSupportMessage,
  normalizeImageIds,
  normalizeSupportBody,
  serializeSupportMessage,
} from '@/lib/support/chat'

/** Support desk: reply to a visitor with text and/or images. */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    if (!assertSameOrigin(req, res)) return
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return
    if (!(await rateLimit(req, res, { scope: 'admin-support-reply', limit: 200, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const id = Number(req.body?.conversation_id)
    const body = normalizeSupportBody(req.body?.body)
    const imageIds = normalizeImageIds(req.body?.images)
    if (body == null || imageIds == null) {
      return res.status(200).json({ message: 'Message is too long', result: false, data: null })
    }
    if (!body && imageIds.length === 0) {
      return res.status(200).json({ message: 'Write a reply or attach an image', result: false, data: null })
    }
    const conversation =
      Number.isSafeInteger(id) && id > 0
        ? await prisma.support_conversations.findFirst({ where: { id, status: 1 } })
        : null
    if (!conversation) {
      return res.status(200).json({ message: 'Conversation not found', result: false, data: null })
    }

    if (imageIds.length > 0) {
      const rows = await prisma.support_images.findMany({ where: { image_id: { in: imageIds }, status: 1 } })
      const ok =
        rows.length === imageIds.length &&
        rows.every(
          (r) =>
            r.conversation_id === conversation.id ||
            (r.conversation_id == null && r.uploader_user_id === admin.userId)
        )
      if (!ok) {
        return res.status(200).json({ message: 'Image upload expired, attach it again', result: false, data: null })
      }
      await prisma.support_images.updateMany({
        where: { image_id: { in: imageIds } },
        data: { conversation_id: conversation.id },
      })
    }

    const message = await appendSupportMessage({
      conversation,
      sender: 'admin',
      adminUserId: admin.userId,
      body,
      imageIds,
    })
    return res.status(200).json({ message: '', result: true, data: { message: serializeSupportMessage(message) } })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
