import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '../..'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { BLOCKSCAN } from '@/packages/web3/block_scan'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return

    if (req.method === HttpMethod.GET) {
      if (!(await rateLimit(req, res, { scope: 'rl-admin-risk-entries', limit: 120, windowMs: 15 * 60 * 1000 }))) {
        return
      }
      const resp = await BLOCKSCAN.listRiskEntries({
        chainId: Number(req.query.chain_id || 0) || undefined,
        address: String(req.query.address || '').trim() || undefined,
        listType: String(req.query.list_type || '').trim() || undefined,
        source: String(req.query.source || '').trim() || undefined,
        page: Number(req.query.page || 1) || 1,
        pageSize: Number(req.query.page_size || 20) || 20,
      })
      if (!resp.ok) {
        return res.status(200).json({ message: resp.error || 'Failed to list entries', result: false, data: null })
      }
      return res.status(200).json({ message: '', result: true, data: resp.data })
    }

    if (req.method === HttpMethod.POST) {
      if (!(await rateLimit(req, res, { scope: 'rl-admin-risk-upsert', limit: 60, windowMs: 15 * 60 * 1000 }))) {
        return
      }
      const address = String(req.body?.address || '').trim()
      const listType = String(req.body?.list_type || '').trim()
      if (!address || (listType !== 'block' && listType !== 'review')) {
        return res.status(200).json({ message: 'address and list_type=block|review are required', result: false, data: null })
      }
      const resp = await BLOCKSCAN.upsertRiskEntry({
        chainId: Number(req.body?.chain_id || 0) || 0,
        address,
        listType,
        reason: String(req.body?.reason || '').trim(),
      })
      if (!resp.ok) {
        return res.status(200).json({ message: resp.error || 'Failed to save entry', result: false, data: null })
      }
      return res.status(200).json({ message: '', result: true, data: resp.data })
    }

    return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
