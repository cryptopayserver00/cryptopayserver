export const MCP_PROTOCOL_VERSION = '2024-11-05'

export type JsonRpcId = string | number | null

export type JsonRpcRequest = {
  jsonrpc?: string
  id?: JsonRpcId
  method?: string
  params?: Record<string, unknown>
}

export type McpTool = {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

export const AGENT_TOOLS: McpTool[] = [
  {
    name: 'get_store',
    description:
      'Return the store bound to this API key: name, default currency, and enabled payment chains. Read-only.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_invoices',
    description:
      'List recent invoices for this store. Optional filters: network (1 mainnet, 2 testnet), order_status, limit (max 50). Read-only.',
    inputSchema: {
      type: 'object',
      properties: {
        network: { type: 'integer', enum: [1, 2] },
        order_status: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 50 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_invoice',
    description: 'Look up one invoice by order_id and return status plus checkout URL. Read-only.',
    inputSchema: {
      type: 'object',
      properties: {
        order_id: { type: 'string', description: 'Invoice order_id' },
      },
      required: ['order_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_invoice',
    description:
      'Create an on-chain invoice. The server prices the invoice. Cannot sign, send, sweep, release, refund, or change wallets.',
    inputSchema: {
      type: 'object',
      properties: {
        amount: { type: 'string', description: 'Fiat amount, for example 10.00' },
        currency: { type: 'string', description: 'Fiat currency, for example USD' },
        chain_id: { type: 'integer', description: 'CPS payment chain id, Bitcoin=1 … Arbitrum Nova=15' },
        network: { type: 'integer', enum: [1, 2] },
        crypto: { type: 'string', description: 'Asset symbol, for example BTC, ETH, USDT' },
        description: { type: 'string' },
        buyer_email: { type: 'string' },
        metadata: { type: 'string' },
      },
      required: ['amount', 'currency', 'chain_id', 'network', 'crypto'],
      additionalProperties: false,
    },
  },
]

export function jsonRpcResult(id: JsonRpcId, result: unknown) {
  return { jsonrpc: '2.0', id: id ?? null, result }
}

export function jsonRpcError(id: JsonRpcId, code: number, message: string) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } }
}

export function isJsonRpcNotification(body: JsonRpcRequest): boolean {
  return body.id === undefined
}

export function mcpInitializeResult(_clientVersion?: unknown) {
  return {
    protocolVersion: MCP_PROTOCOL_VERSION,
    capabilities: { tools: {} },
    serverInfo: { name: 'cryptopayserver', version: '0.1.0' },
    instructions:
      'CryptoPayServer agent tools. Read invoices and create checkout invoices. Funds cannot be signed, sent, swept, released, or refunded through this interface.',
  }
}

export function mcpToolText(data: unknown, isError = false) {
  return {
    content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }],
    isError,
  }
}
