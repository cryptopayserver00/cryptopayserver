import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import { completeChat } from '@/lib/ai/client'
import {
  decryptStoreApiKey,
  getOrCreatePlatformAiSettings,
  getOrCreateStoreAiSettings,
} from '@/lib/ai/settings'
import { resolveAiCredentials } from '@/lib/ai/access'
import { AI_KEY_MODE, normalizeAiKeyMode } from '@/lib/ai/constants'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.body.store_id,
      STORE_PERMISSION.ModifyStores,
      req.body.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: `test_ai_setting:${access.userId}`,
        limit: 20,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const [store, platform] = await Promise.all([
      getOrCreateStoreAiSettings(access.storeId, access.ownerUserId),
      getOrCreatePlatformAiSettings(),
    ])

    const mode = normalizeAiKeyMode(req.body.key_mode || store.key_mode)
    let baseUrl = store.base_url
    let model = store.model
    let apiKey = decryptStoreApiKey(store)

    if (mode === AI_KEY_MODE.Platform) {
      const resolved = await resolveAiCredentials({
        store: { ...store, enabled: 1, key_mode: AI_KEY_MODE.Platform },
        platform,
      })
      if (!resolved.ok) {
        return res.status(200).json({ message: resolved.reason, result: false, data: null })
      }
      baseUrl = resolved.credentials.baseUrl
      model = resolved.credentials.model
      apiKey = resolved.credentials.apiKey
    } else if (typeof req.body.api_key === 'string' && req.body.api_key.trim()) {
      apiKey = req.body.api_key.trim()
      if (typeof req.body.base_url === 'string' && req.body.base_url.trim()) {
        baseUrl = req.body.base_url.trim()
      }
      if (typeof req.body.model === 'string' && req.body.model.trim()) {
        model = req.body.model.trim()
      }
    }

    if (!apiKey) {
      return res.status(200).json({ message: 'AI API key is not configured', result: false, data: null })
    }

    const result = await completeChat({
      baseUrl,
      apiKey,
      model,
      timeoutMs: 20000,
      maxTokens: 16,
      messages: [
        { role: 'system', content: 'Reply with the single word pong.' },
        { role: 'user', content: 'ping' },
      ],
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: { ok: true, preview: result.content.slice(0, 80) },
    })
  } catch (e: any) {
    console.error(e)
    return res.status(200).json({
      message: e?.message || 'AI connection test failed',
      result: false,
      data: null,
    })
  }
}
