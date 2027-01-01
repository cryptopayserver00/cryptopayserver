import { afterEach, describe, expect, it, vi } from 'vitest'
import { canOfferFunding, checkFunding, fundingTarget, readFundingBalance, verifyFundingWindow } from '@/lib/invoice/usdc-funding'
import { fundingText } from '@/lib/invoice/funding-copy'
import { CHAINS } from '@/packages/constants/blockchain/chain'

const contract = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'
const now = Date.parse('2026-12-29T12:00:00Z')
const order = {
  network: 1,
  chainId: CHAINS.BASE,
  orderId: 123456789012345,
  paid: 2,
  fundingEligible: true,
  hash: '',
  crypto: 'USDC',
  cryptoDecimals: 6,
  orderStatus: 'Processing',
  expirationAt: new Date(now + 60000).toISOString(),
  cryptoAmount: '0.000001',
  destinationAddress: '0x' + '1'.repeat(40),
}

describe('Native USDC invoice funding', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('pins the mainnet chain, token, amount and unpaid status', () => {
    expect(fundingTarget(order, contract)?.required).toBe(BigInt(1))
    expect(fundingTarget(order)).toBeUndefined()
    expect(fundingTarget(order, order.destinationAddress)).toBeUndefined()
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
      expect(fundingTarget({ ...order, ...patch }, contract)).toBeUndefined()
  })

  it('suppresses funding when a payment is recorded but the checkout hides its hash', async () => {
    vi.useFakeTimers().setSystemTime(now)
    for (const [chainId, token] of [
      [CHAINS.BASE, contract],
      [CHAINS.AVALANCHE, '0xb97ef9ef8734c71904d8002f8b6bc66dd9c48a6e'],
    ] as const) {
      const invoice = { network: 1, chain_id: chainId, crypto: 'USDC', order_status: 'Processing', paid: 2, hash: null }
      expect(canOfferFunding(invoice)).toBe(true)
      expect(canOfferFunding({ ...invoice, hash: 'recorded' })).toBe(false)
      const current = { ...order, chainId }
      for (const fundingEligible of [false, undefined]) {
        const fresh = { ...current, fundingEligible }
        expect(fundingTarget(fresh, token)).toBeUndefined()
        const read = vi.fn(async () => ({ usdc: BigInt(0), native: BigInt(1) }))
        expect(await checkFunding({ order: current, contract: token, refresh: async () => fresh }, read)).toBeUndefined()
        expect(read).not.toHaveBeenCalled()
      }
    }
  })

  it('requires a new read of the same unpaid invoice', async () => {
    vi.useFakeTimers().setSystemTime(now)
    for (const fresh of [
      undefined,
      { ...order, paid: 1 },
      { ...order, orderStatus: 'Settled' },
      { ...order, chainId: CHAINS.AVALANCHE },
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

  it('pins the exact Avalanche USDC token and keeps chain-specific routes', () => {
    const avalanche = { ...order, chainId: CHAINS.AVALANCHE, cryptoAmount: '100.000001' }
    const token = '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E'
    expect(fundingTarget(avalanche, contract)).toBeUndefined()
    expect(fundingTarget(avalanche, '0xA7D7079b0FEaD91F3e65f86E8915Cb59c1a4C664')).toBeUndefined()
    expect(fundingTarget(avalanche, token)).toMatchObject({
      required: BigInt(100000001), chainId: 43114, native: 'AVAX', source: 'Base',
    })
    expect(fundingTarget({ ...avalanche, network: 2 }, token)).toBeUndefined()
  })

  it('requires a fresh unpaid invoice and verified shortfall before showing routes', async () => {
    vi.useFakeTimers().setSystemTime(now)
    const props = { order, contract, refresh: async () => order }
    const readBalance = vi.fn(async () => ({ usdc: BigInt(0), native: BigInt(1) }))
    expect(await checkFunding({ ...props, refresh: async () => undefined }, readBalance)).toBeUndefined()
    expect(readBalance).not.toHaveBeenCalled()
    const result = await checkFunding(props, readBalance)
    expect(result).toMatchObject({
      funded: false, shortfall: BigInt(1),
      swap: 'https://www.bitpont.com/swap/base/eth/usdc/#swap-workspace',
      bridge: 'https://www.bitpont.com/bridge/arbitrum/usdc/base/usdc/#bridgeTicket',
      bnbBridge: 'https://www.bitpont.com/bridge/evm-56/usdc/base/usdc/#bridgeTicket',
      solanaBridge: 'https://www.bitpont.com/bridge/solana/usdc/base/usdc/#bridgeTicket',
    })
    expect(readBalance).toHaveBeenCalledWith(expect.objectContaining({ chainId: 8453, contract: contract.toLowerCase() }))
    expect(await checkFunding(props, async () => ({ usdc: BigInt(1), native: BigInt(1) }))).toEqual({
      until: now + 15000, funded: true,
    })
    expect(await checkFunding(props, async () => ({ usdc: BigInt(2), native: null }))).toEqual({
      until: now + 15000, funded: true,
    })
  })

  it('suppresses swap for zero or unknown native balance and expires slow reads', async () => {
    vi.useFakeTimers().setSystemTime(now)
    const props = { order, contract, refresh: async () => order }
    for (const native of [null, BigInt(0)]) {
      expect(await checkFunding(props, async () => ({ usdc: BigInt(0), native }))).toMatchObject({
        funded: false, swap: undefined, bridge: expect.any(String),
      })
    }
    await expect(checkFunding(props, async () => { throw new Error('RPC failed') })).rejects.toThrow('RPC failed')
    expect(await checkFunding(props, async () => {
      vi.setSystemTime(now + 15000)
      return { usdc: BigInt(0), native: BigInt(1) }
    })).toBeUndefined()
  })

  it('uses only static privacy-preserving Avalanche preview destinations', async () => {
    vi.useFakeTimers().setSystemTime(now)
    const avalanche = { ...order, chainId: CHAINS.AVALANCHE, cryptoAmount: '100.000001' }
    const result = await checkFunding({
      order: avalanche, contract: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E',
      refresh: async () => avalanche,
    }, async () => ({ usdc: BigInt(50000000), native: BigInt(1) }))
    expect(result).toMatchObject({
      funded: false, shortfall: BigInt(50000001),
      swap: 'https://www.bitpont.com/swap/avalanche/avax/usdc/',
      bridge: 'https://www.bitpont.com/bridge/base/usdc/avalanche/usdc/',
      bnbBridge: 'https://www.bitpont.com/bridge/evm-56/usdc/avalanche/usdc/#bridgeTicket',
      solanaBridge: 'https://www.bitpont.com/bridge/solana/usdc/avalanche/usdc/#bridgeTicket',
    })
    if (!result || result.funded) throw new Error('Expected shortfall')
    for (const href of [result.swap, result.bridge, result.bnbBridge, result.solanaBridge]) {
      expect(new URL(href!).origin).toBe('https://www.bitpont.com')
      expect(new URL(href!).search).toBe('')
      expect(href).not.toContain(avalanche.destinationAddress)
      expect(href).not.toContain(String(avalanche.orderId))
    }
  })

  it('reads only the exact contract on the connected chain and account', async () => {
    const owner = '0x' + '3'.repeat(40)
    const target = fundingTarget(order, contract)!
    const request = vi.fn(async ({ method }: { method: string }) => {
      switch (method) {
        case 'eth_chainId': return '0x2105'
        case 'eth_accounts': return [owner]
        case 'eth_call': return '0x' + '0'.repeat(63) + '1'
        case 'eth_getBalance': return '0x2'
        default: throw new Error('Unexpected method')
      }
    })
    expect(await readFundingBalance({ request }, owner, target)).toEqual({
      usdc: BigInt(1), native: BigInt(2),
    })
    expect(request.mock.calls.map(([args]) => args.method)).toEqual([
      'eth_chainId', 'eth_accounts', 'eth_call', 'eth_getBalance', 'eth_chainId', 'eth_accounts',
    ])
    expect(request).toHaveBeenCalledWith({
      method: 'eth_call', params: [{
        to: contract.toLowerCase(), data: '0x70a08231' + owner.slice(2).padStart(64, '0'),
      }, 'latest'],
    })
  })

  it('rejects changed network/account, malformed balance and failed token RPC', async () => {
    const owner = '0x' + '3'.repeat(40)
    const target = fundingTarget(order, contract)!
    const request = (chain: string, accounts: string[], returned: string) => vi.fn(async ({ method }: { method: string }) => {
      switch (method) {
        case 'eth_chainId': return chain
        case 'eth_accounts': return accounts
        case 'eth_call': return returned
        default: throw new Error('RPC failed')
      }
    })
    await expect(readFundingBalance({ request: request('0xa86a', [owner], '0x0') }, owner, target)).rejects.toThrow('changed')
    await expect(readFundingBalance({ request: request('0x2105', ['0x' + '4'.repeat(40)], '0x0') }, owner, target)).rejects.toThrow('changed')
    await expect(readFundingBalance({ request: request('0x2105', [owner], '0x0') }, owner, target)).rejects.toThrow('Invalid token balance')
    let chainReads = 0
    const changed = vi.fn(async ({ method }: { method: string }) => {
      if (method === 'eth_chainId') return ++chainReads === 1 ? '0x2105' : '0xa86a'
      if (method === 'eth_accounts') return [owner]
      if (method === 'eth_call') return '0x' + '0'.repeat(64)
      throw new Error('Native balance unavailable')
    })
    await expect(readFundingBalance({ request: changed }, owner, target)).rejects.toThrow('changed')
    expect(await readFundingBalance({ request: request('0x2105', [owner], '0x' + '0'.repeat(64)) }, owner, target)).toEqual({
      usdc: BigInt(0), native: null,
    })
  })

  it('includes all action and disclosure strings in the checkout languages', () => {
    for (const locale of ['en', 'es', 'fr', 'hi', 'ja', 'ko', 'pt', 'ru', 'zh']) {
      const labels = { network: 'Avalanche', native: 'AVAX', source: 'Base', amount: '12.3' }
      for (const field of ['Help', 'Notice', 'Check', 'Swap', 'Bridge', 'Failed', 'Sufficient', 'Shortfall'] as const) {
        const message = fundingText(locale, field, labels)
        expect(message).toBeTruthy()
        expect(message).not.toContain('{{')
      }
      expect(fundingText(locale, 'Notice', labels)).toContain('Bitpont')
      expect(fundingText(locale, 'Notice', labels)).toContain('AVAX')
      expect(fundingText(locale, 'Shortfall', labels)).toContain('12.3')
    }
  })
})
