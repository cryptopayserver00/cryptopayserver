import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import {
  apiKeyHasPermission,
  forbidden,
  getStoreAccess,
  rateLimit,
  requireAuthOrApiKey,
  STORE_PERMISSION,
  storeAccessHasPermission,
} from '@/lib/auth'
import { serializeEscrowDecision } from '@/lib/escrow/decision'

/** Merchant view of escrow decisions for one invoice: actor, reason, and signed receipt. */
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
        (!storeAccessHasPermission(access, STORE_PERMISSION.ViewStores) &&
          !storeAccessHasPermission(access, STORE_PERMISSION.ModifyInvoices) &&
          !storeAccessHasPermission(access, STORE_PERMISSION.ManagePayouts))
      ) {
        return forbidden(res, 'Insufficient store permission')
      }
    }

    if (
      !(await rateLimit(req, res, {
        scope: `find_escrow_decisions:${storeId}`,
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const orderId = Number(req.query.order_id)
    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      return res.status(200).json({ message: 'Invalid order_id', result: false, data: null })
    }

    const [rows, settings] = await Promise.all([
      prisma.escrow_decisions.findMany({
        where: { store_id: storeId, order_id: orderId, status: 1 },
        orderBy: { id: 'asc' },
      }),
      prisma.escrow_settings.findFirst({
        where: { store_id: storeId, status: 1 },
        select: { share_receipts_on_checkout: true },
      }),
    ])

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        sharedOnCheckout: settings?.share_receipts_on_checkout === 1,
        decisions: rows.map(serializeEscrowDecision),
      },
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
