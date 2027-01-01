import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { assertSameOrigin, rateLimit } from '@/lib/auth'
import {
  appendSupportMessage,
  claimSupportImages,
  getOrCreateVisitorConversation,
  normalizeImageIds,
  normalizeSupportBody,
  notifySupportMessage,
  resolveSupportVisitor,
  serializeSupportMessage,
} from '@/lib/support/chat'

/** Visitor sends one message with optional text and up to 4 images. */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    if (!assertSameOrigin(req, res)) return
    if (!(await rateLimit(req, res, { scope: 'support-send', limit: 30, windowMs: 10 * 60 * 1000 }))) {
      return
    }

    const body = normalizeSupportBody(req.body?.body)
    const imageIds = normalizeImageIds(req.body?.images)
    if (body == null || imageIds == null) {
      return res.status(200).json({ message: 'Message is too long', result: false, data: null })
    }
    if (!body && imageIds.length === 0) {
      return res.status(200).json({ message: 'Write a message or attach an image', result: false, data: null })
    }

    const visitor = await resolveSupportVisitor(req, res, { createGuest: true })
    if (!visitor.userId && !visitor.guestHash) {
      return res.status(200).json({ message: 'Could not start the conversation', result: false, data: null })
    }

    const conversation = await getOrCreateVisitorConversation(visitor, req, {
      name: req.body?.name,
      email: req.body?.email,
      pageUrl: req.body?.page,
    })
    if (!(await claimSupportImages(imageIds, conversation, visitor))) {
      return res.status(200).json({ message: 'Image upload expired, attach it again', result: false, data: null })
    }

    const message = await appendSupportMessage({ conversation, sender: 'visitor', body, imageIds })
    void notifySupportMessage(conversation, message)

    return res.status(200).json({
      message: '',
      result: true,
      data: { conversationId: conversation.id, message: serializeSupportMessage(message) },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
