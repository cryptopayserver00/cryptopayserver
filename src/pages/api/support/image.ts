import type { NextApiRequest, NextApiResponse } from 'next'
import fs from 'fs'
import { CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { isPlatformAdminEmail, rateLimit } from '@/lib/auth'
import {
  SUPPORT_IMAGE_ID_RE,
  findVisitorConversation,
  resolveSupportVisitor,
  supportImagePath,
} from '@/lib/support/chat'

/** Serve a support chat image to its conversation's visitor or a platform admin. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    if (!(await rateLimit(req, res, { scope: 'support-image', limit: 600, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const id = String(req.query.id || '')
    const image = SUPPORT_IMAGE_ID_RE.test(id)
      ? await prisma.support_images.findFirst({ where: { image_id: id, status: 1 } })
      : null
    if (!image) return res.status(404).json({ message: 'Not found', result: false, data: null })

    const visitor = await resolveSupportVisitor(req, res, { createGuest: false })
    let allowed = false
    if (image.conversation_id == null) {
      // Not sent yet: only the uploader may preview it.
      allowed =
        (visitor.userId != null && image.uploader_user_id === visitor.userId) ||
        (visitor.guestHash != null && image.uploader_hash === visitor.guestHash)
    } else {
      const own = await findVisitorConversation(visitor)
      allowed = own?.id === image.conversation_id
    }
    if (!allowed && visitor.userId) {
      const user = await prisma.users.findFirst({
        where: { id: visitor.userId, status: 1 },
        select: { email: true },
      })
      allowed = Boolean(user && isPlatformAdminEmail(user.email))
    }
    if (!allowed) return res.status(404).json({ message: 'Not found', result: false, data: null })

    const file = supportImagePath(image.image_id, image.mime)
    if (!file || !fs.existsSync(file)) {
      return res.status(404).json({ message: 'Not found', result: false, data: null })
    }
    res.setHeader('Content-Type', image.mime)
    res.setHeader('Content-Length', String(image.size))
    res.setHeader('Cache-Control', 'private, max-age=3600')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Disposition', 'inline')
    fs.createReadStream(file).pipe(res)
  } catch (e) {
    console.error(e)
    if (!res.headersSent) {
      return res.status(500).json({ message: 'Internal server error', result: false, data: null })
    }
    res.end()
  }
}
