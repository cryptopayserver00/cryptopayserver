import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit } from '@/lib/auth'
import { listReceiptPublicKeys } from '@/lib/escrow/decision'

/** Public keys a store has used to sign escrow receipts, including retired keys. */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (
      !(await rateLimit(req, res, {
        scope: 'pub-find-escrow-receipt-keys',
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const storeId = Number(req.query.store_id)
    if (!Number.isSafeInteger(storeId) || storeId <= 0 || storeId > 2147483647) {
      return res.status(200).json({ message: 'Invalid store_id', result: false, data: null })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: { storeId, keys: await listReceiptPublicKeys(storeId) },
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
