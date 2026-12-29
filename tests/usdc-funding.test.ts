import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isBaseUsdcInvoice, verifyFundingWindow } from '@/components/Invoices/UsdcFundingHelp'
import { CHAINS } from '@/packages/constants/blockchain/chain'

const contract = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'
const now = Date.parse('2026-12-29T12:00:00Z')
const order = {
  network: 1,
  chainId: CHAINS.BASE,
  orderId: 123456789012345,
  paid: 2,
  hash: '',
  crypto: 'USDC',
  cryptoDecimals: 6,
  orderStatus: 'Processing',
  expirationAt: new Date(now + 60000).toISOString(),
  cryptoAmount: '0.000001',
  destinationAddress: '0x' + '1'.repeat(40),
}

describe('Base invoice funding', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('pins the mainnet chain, token, amount and unpaid status', () => {
    expect(isBaseUsdcInvoice(order, contract)).toBe(true)
    expect(isBaseUsdcInvoice(order)).toBe(false)
    expect(isBaseUsdcInvoice(order, order.destinationAddress)).toBe(false)
    for (const patch of [
      { network: 2 },
      { chainId: CHAINS.ARBITRUM },
      { crypto: 'USDC.e' },
      { cryptoDecimals: 18 },
      { cryptoAmount: '0' },
      { cryptoAmount: '0.0000001' },
      { orderStatus: 'Settled' },
      { orderStatus: 'Expired' },
      { orderStatus: 'Invalid' },
      { paid: 1 },
      { paid: 0 },
      { hash: '0xabc' },
      { destinationAddress: '0x' + '0'.repeat(40) },
      { destinationAddress: contract },
    ])
      expect(isBaseUsdcInvoice({ ...order, ...patch }, contract)).toBe(false)
  })

  it('requires a new read of the same unpaid invoice', async () => {
    vi.useFakeTimers().setSystemTime(now)
    for (const fresh of [
      undefined,
      { ...order, paid: 1 },
      { ...order, orderStatus: 'Settled' },
      { ...order, orderId: 1 },
      { ...order, destinationAddress: '0x' + '2'.repeat(40) },
      { ...order, cryptoAmount: '1' },
      { ...order, expirationAt: new Date(now + 61000).toISOString() },
    ])
      expect(
        await verifyFundingWindow({ order, contract, refresh: async () => fresh })
      ).toBeUndefined()
  })

  it('limits the window to 15 seconds from request start or the earlier invoice expiry', async () => {
    vi.useFakeTimers().setSystemTime(now)
    for (const duration of [5000, 60000]) {
      const current = { ...order, expirationAt: new Date(now + duration).toISOString() }
      expect(
        await verifyFundingWindow({ order: current, contract, refresh: async () => current })
      ).toBe(now + Math.min(duration, 15000))
    }
    const refresh = vi.fn(async () => order)
    vi.setSystemTime(now + 60000)
    expect(await verifyFundingWindow({ order, contract, refresh })).toBeUndefined()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('rejects a slow response even when the status is unchanged', async () => {
    vi.useFakeTimers().setSystemTime(now)
    const refresh = async () => {
      vi.setSystemTime(now + 15000)
      return order
    }
    expect(await verifyFundingWindow({ order, contract, refresh })).toBeUndefined()
  })

  it('includes all action and disclosure strings in the checkout languages', () => {
    for (const locale of ['en', 'es', 'fr', 'hi', 'ja', 'ko', 'pt', 'ru', 'zh']) {
      const messages = JSON.parse(
        readFileSync('public/locales/' + locale + '/translation.json', 'utf8')
      ).public.invoice
      for (const field of ['Help', 'Notice', 'Check', 'Swap', 'Bridge', 'Failed'])
        expect(messages['funding' + field]).toBeTruthy()
      expect(messages.fundingNotice).toContain('Bitpont')
    }
  })
})
