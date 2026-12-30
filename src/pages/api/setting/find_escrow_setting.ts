import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import {
  getOrCreateEscrowSettings,
  serializeEscrowSettings,
  withCreate2ForNetwork,
} from '@/lib/escrow/settings'
import { isCreate2Configured } from '@/lib/create2/address'
import { parseCpsNetworkId } from '@/lib/network'
import { listReceiptPublicKeys } from '@/lib/escrow/decision'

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
        scope: 'rl-find_escrow_setting',
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const network = parseCpsNetworkId(req.query.network) ?? 1
    const settings = await getOrCreateEscrowSettings(access.storeId, access.userId)
    const scoped = withCreate2ForNetwork(settings, network)
    const receiptKeys = await listReceiptPublicKeys(access.storeId)

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        ...serializeEscrowSettings(settings, network),
        create2Configured: isCreate2Configured(scoped),
        receiptKeyId: receiptKeys.find((key) => key.active)?.keyId ?? null,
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
