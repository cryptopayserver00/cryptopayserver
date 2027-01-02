import { describe, expect, it } from 'vitest'
import { agentCanCreateInvoice, agentCanViewInvoices } from '@/lib/agent/permissions'
import {
  AGENT_TOOLS,
  jsonRpcError,
  jsonRpcResult,
  mcpInitializeResult,
  mcpToolText,
} from '@/lib/agent/mcp'

describe('agent API key permissions', () => {
  it('lets view, create, or modify keys read invoices', () => {
    expect(agentCanViewInvoices('1')).toBe(true)
    expect(agentCanViewInvoices('2')).toBe(true)
    expect(agentCanViewInvoices('3')).toBe(true)
    expect(agentCanViewInvoices('')).toBe(false)
  })

  it('requires create permission to issue invoices', () => {
    expect(agentCanCreateInvoice('2')).toBe(true)
    expect(agentCanCreateInvoice('1,3')).toBe(false)
  })
})

describe('mcp json-rpc helpers', () => {
  it('lists the four narrow agent tools', () => {
    expect(AGENT_TOOLS.map((tool) => tool.name)).toEqual([
      'get_store',
      'list_invoices',
      'get_invoice',
      'create_invoice',
    ])
  })

  it('builds initialize, result, and error envelopes', () => {
    expect(mcpInitializeResult('2024-11-05').serverInfo.name).toBe('cryptopayserver')
    expect(mcpInitializeResult('2099-01-01').protocolVersion).toBe('2024-11-05')
    expect(jsonRpcResult(1, { ok: true })).toEqual({ jsonrpc: '2.0', id: 1, result: { ok: true } })
    expect(jsonRpcError(2, -32601, 'missing').error.code).toBe(-32601)
    expect(mcpToolText({ orderId: '1' }).content[0].type).toBe('text')
  })
})
