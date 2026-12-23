import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '../..'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { BLOCKSCAN } from '@/packages/web3/block_scan'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return

    if (!(await rateLimit(req, res, { scope: 'rl-admin-node-addresses', limit: 120, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const chainId = Number(req.query.chain_id || 0) || undefined
    const status = Number(req.query.status || 0) || undefined
    const page = Number(req.query.page || 1) || 1
    const pageSize = Number(req.query.page_size || 20) || 20
    const address = String(req.query.address || '').trim() || undefined
    const source = String(req.query.source || '').trim().toLowerCase() || undefined
    const accountRef = String(req.query.account_ref || '').trim() || undefined

    const resp = await BLOCKSCAN.listWalletAddresses({
      chainId,
      status,
      page,
      pageSize,
      address,
      source,
      accountRef,
    })

    if (!resp.ok) {
      return res.status(200).json({
        message: resp.error || 'Failed to fetch node addresses',
        result: false,
        data: null,
      })
    }

    return res.status(200).json({ message: '', result: true, data: resp.data })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
