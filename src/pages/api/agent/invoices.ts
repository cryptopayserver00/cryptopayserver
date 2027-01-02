import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '..'
import { rateLimit } from '@/lib/auth'
import { requireAgentApiKey, runAgentTool } from '@/lib/agent'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const ctx = await requireAgentApiKey(req, res)
    if (!ctx) return
    if (
      !(await rateLimit(req, res, {
        scope: `agent-invoices:${ctx.storeId}`,
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }
    const result = await runAgentTool(ctx, 'list_invoices', {
      network: req.query.network,
      order_status: req.query.order_status,
      limit: req.query.limit,
    })
    if (!result.ok) {
      return res.status(result.status || 200).json({ message: result.message, result: false, data: null })
    }
    return res.status(200).json({ message: '', result: true, data: result.data })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
