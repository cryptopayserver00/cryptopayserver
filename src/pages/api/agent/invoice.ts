import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '..'
import { rateLimit } from '@/lib/auth'
import { requireAgentApiKey, runAgentTool } from '@/lib/agent'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    const ctx = await requireAgentApiKey(req, res)
    if (!ctx) return

    if (req.method === HttpMethod.GET) {
      if (
        !(await rateLimit(req, res, {
          scope: `agent-invoice-get:${ctx.storeId}`,
          limit: 180,
          windowMs: 15 * 60 * 1000,
        }))
      ) {
        return
      }
      const orderId = Array.isArray(req.query.order_id) ? req.query.order_id[0] : req.query.order_id
      const result = await runAgentTool(ctx, 'get_invoice', { order_id: orderId })
      if (!result.ok) {
        return res.status(result.status || 200).json({ message: result.message, result: false, data: null })
      }
      return res.status(200).json({ message: '', result: true, data: result.data })
    }

    if (req.method === HttpMethod.POST) {
      if (
        !(await rateLimit(req, res, {
          scope: `agent-invoice-create:${ctx.storeId}`,
          limit: 30,
          windowMs: 15 * 60 * 1000,
        }))
      ) {
        return
      }
      const result = await runAgentTool(ctx, 'create_invoice', req.body || {}, req)
      if (!result.ok) {
        return res.status(result.status || 200).json({ message: result.message, result: false, data: null })
      }
      return res.status(200).json({ message: '', result: true, data: result.data })
    }

    return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
