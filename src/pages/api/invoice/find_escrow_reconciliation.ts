import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  apiKeyHasPermission,
  forbidden,
  getStoreAccess,
  rateLimit,
  requireAuthOrApiKey,
  STORE_PERMISSION,
  storeAccessHasPermission,
} from '@/lib/auth'
import { buildEscrowReconciliation } from '@/lib/escrow/reconciliation'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const owned = await requireAuthOrApiKey(req, res, req.query.store_id, req.query.user_id)
    if (!owned) return
    const { storeId } = owned

    if (
      owned.via === 'api_key' &&
      !apiKeyHasPermission(owned.permissions, 1) &&
      !apiKeyHasPermission(owned.permissions, 2) &&
      !apiKeyHasPermission(owned.permissions, 3)
    ) {
      return res.status(403).json({
        message: 'API key lacks view-invoice permission',
        result: false,
        data: null,
      })
    }

    if (owned.via === 'session' && owned.actorUserId) {
      const access = await getStoreAccess(owned.storeId, owned.actorUserId)
      if (
        !access ||
        (!storeAccessHasPermission(access, STORE_PERMISSION.ModifyInvoices) &&
          !storeAccessHasPermission(access, STORE_PERMISSION.ManagePayouts))
      ) {
        return forbidden(res, 'Insufficient store permission')
      }
    }

    if (
      !(await rateLimit(req, res, {
        scope: `find_escrow_reconciliation:${storeId}`,
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const orderId = Number(req.query.order_id)
    if (!orderId) {
      return res.status(200).json({ message: 'Invalid order_id', result: false, data: null })
    }

    const result = await buildEscrowReconciliation({ storeId, orderId })
    if (!result.ok) {
      return res.status(200).json({ message: result.message, result: false, data: null })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: result.data,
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
