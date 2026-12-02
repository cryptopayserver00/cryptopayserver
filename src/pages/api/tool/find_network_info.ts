import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { getWalletNetworkInfo } from '@/packages/web3/network_info'
import { rateLimit, requireAuth } from '@/lib/auth'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!(await requireAuth(req, res))) return

    if (!(await rateLimit(req, res, { scope: 'rpc-proxy', limit: 120, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const chainId = Number(req.query.chain_id)
    if (!chainId) {
      return res.status(200).json({ message: 'Invalid chainId', result: false, data: null })
    }

    const network = Number(req.query.network)
    if (!network) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    const info = await getWalletNetworkInfo(network === 1, chainId)

    return res.status(200).json({ message: '', result: true, data: info })
  } catch (e) {
    console.error(e)
    return res.status(200).json({
      message: 'Could not fetch network info',
      result: false,
      data: null,
    })
  }
}
