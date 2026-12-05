import { describe, expect, it } from 'vitest'
import {
  buildInvoiceWebhookData,
  INVOICE_WEBHOOK_EVENT,
} from '@/lib/invoice/webhook-payload'

describe('buildInvoiceWebhookData', () => {
  it('keeps settled and expired payloads on the same field set', () => {
    const settled = buildInvoiceWebhookData({
      chain_id: 6,
      network: 1,
      order_id: 42n,
      currency: 'USD',
      amount: 10,
      crypto: 'USDT',
      crypto_amount: 10,
      rate: 1,
      order_status: 'Settled',
      hash: 'abc',
      from_address: 'TFrom',
      to_address: 'TTo',
      block_timestamp: 1_700_000_000,
      destination_address: 'TDest',
      paid: 1,
      metadata: '{"booking":"1"}',
    })

    const expired = buildInvoiceWebhookData({
      chain_id: 6,
      network: 1,
      order_id: 42n,
      currency: 'USD',
      amount: 10,
      crypto: 'USDT',
      crypto_amount: 10,
      rate: 1,
      order_status: 'Expired',
      destination_address: 'TDest',
      paid: 0,
      metadata: '{"booking":"1"}',
    })

    expect(INVOICE_WEBHOOK_EVENT.Settled).toBe('invoice.settled')
    expect(INVOICE_WEBHOOK_EVENT.Expired).toBe('invoice.expired')
    expect(settled.order_id).toBe(42n)
    expect(settled.hash).toBe('abc')
    expect(settled.block_timestamp).toBe(1_700_000_000_000)
    expect(expired.hash).toBeUndefined()
    expect(expired.order_status).toBe('Expired')
    expect(Object.keys(settled).sort()).toEqual(
      expect.arrayContaining([
        'chain_id',
        'network',
        'order_id',
        'currency',
        'amount',
        'crypto',
        'crypto_amount',
        'rate',
        'order_status',
        'destination_address',
        'paid',
        'metadata',
      ])
    )
  })
})
