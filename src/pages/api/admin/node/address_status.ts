import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '../..'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { BLOCKSCAN } from '@/packages/web3/block_scan'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return

    if (!(await rateLimit(req, res, { scope: 'rl-admin-node-address-status', limit: 60, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const id = Number(req.body?.id || 0) || undefined
    const chainId = Number(req.body?.chain_id || 0) || undefined
    const address = String(req.body?.address || '').trim() || undefined
    const status = Number(req.body?.status)

    if (status !== 1 && status !== 2) {
      return res.status(200).json({ message: 'Invalid status (must be 1 or 2)', result: false, data: null })
    }
    if (!id && (!chainId || !address)) {
      return res.status(200).json({ message: 'id or (chain_id + address) is required', result: false, data: null })
    }

    const resp = await BLOCKSCAN.setWalletAddressStatus({
      id,
      chainId,
      address,
      status,
    })

    if (!resp.ok) {
      return res.status(200).json({
        message: resp.error || 'Failed to update address watch status',
        result: false,
        data: null,
      })
    }

    return res.status(200).json({ message: '', result: true, data: resp.data || null })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
