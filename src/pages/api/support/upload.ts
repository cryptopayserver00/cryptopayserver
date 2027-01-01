import type { NextApiRequest, NextApiResponse } from 'next'
import fs from 'fs'
import formidable from 'formidable'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { assertSameOrigin, rateLimit } from '@/lib/auth'
import {
  SUPPORT_IMAGE_MAX_BYTES,
  resolveSupportVisitor,
  storeSupportImage,
} from '@/lib/support/chat'

export const config = { api: { bodyParser: false } }

/** Upload one support chat image (visitors and platform admins). */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    if (!assertSameOrigin(req, res)) return
    if (!(await rateLimit(req, res, { scope: 'support-upload', limit: 40, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const visitor = await resolveSupportVisitor(req, res, { createGuest: true })
    if (!visitor.userId && !visitor.guestHash) {
      return res.status(200).json({ message: 'Could not start the conversation', result: false, data: null })
    }

    const form = formidable({ maxFileSize: SUPPORT_IMAGE_MAX_BYTES, maxFiles: 1, multiples: false })
    let files: formidable.Files
    try {
      ;[, files] = await form.parse(req)
    } catch {
      return res.status(200).json({ message: 'Image must be 5 MB or smaller', result: false, data: null })
    }
    const file = files.file?.[0]
    if (!file) {
      return res.status(200).json({ message: 'Choose an image', result: false, data: null })
    }
    try {
      const buffer = await fs.promises.readFile(file.filepath)
      const stored = await storeSupportImage({ buffer, visitor })
      if (!stored) {
        return res
          .status(200)
          .json({ message: 'Only PNG, JPEG, GIF or WebP images are allowed', result: false, data: null })
      }
      return res.status(200).json({ message: '', result: true, data: stored })
    } finally {
      await fs.promises.unlink(file.filepath).catch(() => undefined)
    }
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
