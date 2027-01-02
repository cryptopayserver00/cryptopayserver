import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '.'
import { rateLimit } from '@/lib/auth'
import { requireAgentApiKey, runAgentTool } from '@/lib/agent'
import {
  AGENT_TOOLS,
  isJsonRpcNotification,
  jsonRpcError,
  jsonRpcResult,
  mcpInitializeResult,
  mcpToolText,
  type JsonRpcRequest,
} from '@/lib/agent/mcp'

async function handleRpc(
  req: NextApiRequest,
  body: JsonRpcRequest,
  ctx: NonNullable<Awaited<ReturnType<typeof requireAgentApiKey>>>
) {
  const method = String(body.method || '')
  const id = body.id ?? null
  const params = (body.params || {}) as Record<string, unknown>

  if (method === 'initialize') {
    return jsonRpcResult(id, mcpInitializeResult(params.protocolVersion))
  }
  if (method === 'notifications/initialized' || method === 'initialized') {
    return null
  }
  if (method === 'ping') {
    return jsonRpcResult(id, {})
  }
  if (method === 'tools/list') {
    return jsonRpcResult(id, { tools: AGENT_TOOLS })
  }
  if (method === 'tools/call') {
    const name = String(params.name || '')
    const args =
      params.arguments && typeof params.arguments === 'object'
        ? (params.arguments as Record<string, unknown>)
        : {}
    const result = await runAgentTool(ctx, name, args, req)
    if (!result.ok) return jsonRpcResult(id, mcpToolText(result.message, true))
    return jsonRpcResult(id, mcpToolText(result.data))
  }
  if (isJsonRpcNotification(body)) return null
  return jsonRpcError(id, -32601, `Method not found: ${method}`)
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method === HttpMethod.GET) {
      return res.status(405).json({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'POST JSON-RPC to /api/mcp with X-API-Key or Authorization Bearer' },
      })
    }
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const ctx = await requireAgentApiKey(req, res as NextApiResponse<ResponseData>)
    if (!ctx) return

    if (
      !(await rateLimit(req, res as NextApiResponse<ResponseData>, {
        scope: `mcp:${ctx.storeId}`,
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const payload = req.body
    if (Array.isArray(payload)) {
      const out = []
      for (const item of payload) {
        const reply = await handleRpc(req, item || {}, ctx)
        if (reply) out.push(reply)
      }
      return res.status(200).json(out)
    }

    const reply = await handleRpc(req, (payload || {}) as JsonRpcRequest, ctx)
    if (!reply) return res.status(202).end()
    return res.status(200).json(reply)
  } catch (e) {
    console.error(e)
    return res.status(500).json(jsonRpcError(null, -32603, 'Internal error'))
  }
}
