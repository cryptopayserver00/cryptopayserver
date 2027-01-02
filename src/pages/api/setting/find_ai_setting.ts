import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import {
  getOrCreatePlatformAiSettings,
  getOrCreateStoreAiSettings,
  loadAiAccessStatus,
  serializeStoreAiSettings,
} from '@/lib/ai'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.query.store_id,
      STORE_PERMISSION.ViewStores,
      req.query.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: 'rl-find_ai_setting',
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const [store, platform, accessStatus] = await Promise.all([
      getOrCreateStoreAiSettings(access.storeId, access.ownerUserId),
      getOrCreatePlatformAiSettings(),
      loadAiAccessStatus(access.storeId, access.ownerUserId),
    ])

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        ...serializeStoreAiSettings({ store, platform }),
        access: accessStatus,
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
