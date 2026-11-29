import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit } from '@/lib/auth'
import { loadPublicStoreProfile } from '@/lib/store/public-store'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (
      !(await rateLimit(req, res, {
        scope: 'pub-find-store-by-id',
        limit: 300,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const key = String(req.query.slug || req.query.id || '').trim()
    if (!key) {
      return res.status(200).json({ message: 'Invalid slug', result: false, data: null })
    }

    const store = await loadPublicStoreProfile(key)
    if (!store) {
      return res.status(200).json({ message: 'Store not found', result: false, data: null })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: store,
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
