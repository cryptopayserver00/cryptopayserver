import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'
import {
  applyStoreAiUpdate,
  getOrCreatePlatformAiSettings,
  getOrCreateStoreAiSettings,
  serializeStoreAiSettings,
} from '@/lib/ai'
import { assertSafeAiBaseUrl } from '@/lib/ai/safe-base-url'
import { AI_KEY_MODE, normalizeAiKeyMode } from '@/lib/ai/constants'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.PUT) {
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
        scope: `update_ai_setting:${access.userId}`,
        limit: 40,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const current = await getOrCreateStoreAiSettings(access.storeId, access.ownerUserId)
    const next = applyStoreAiUpdate(req.body || {}, current)
    const keyMode = normalizeAiKeyMode(next.key_mode)

    if (keyMode === AI_KEY_MODE.Byok) {
      const safe = await assertSafeAiBaseUrl(next.base_url)
      if (!safe.ok) {
        return res.status(200).json({ message: safe.message, result: false, data: null })
      }
      next.base_url = safe.url
    }

    const updated = await prisma.store_ai_settings.update({
      where: { id: current.id },
      data: next,
    })
    const platform = await getOrCreatePlatformAiSettings()

    await writeOperationLog({
      storeId: access.storeId,
      actorUserId: access.actorUserId,
      actorEmail: await resolveActorEmail(access.actorUserId),
      action: AUDIT_ACTION.AI_SETTINGS_UPDATE,
      category: AUDIT_CATEGORY.SETTINGS,
      resourceType: 'store_ai_settings',
      resourceId: access.storeId,
      summary: 'AI assistant settings updated',
      metadata: {
        enabled: updated.enabled,
        key_mode: updated.key_mode,
        model: updated.model,
        has_api_key: Boolean(updated.api_key),
      },
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: serializeStoreAiSettings({ store: updated, platform }),
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
