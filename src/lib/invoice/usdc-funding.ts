import { CHAINS } from '@/packages/constants/blockchain/chain'
import { COINS } from '@/packages/constants/blockchain/coin'
import type { OrderType } from '@/utils/types'

const targets = {
  [CHAINS.BASE]: {
    chainId: 8453,
    network: 'Base',
    native: 'ETH',
    source: 'Arbitrum',
    contract: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
    swap: 'https://www.bitpont.com/swap/base/eth/usdc/#swap-workspace',
    bridge: 'https://www.bitpont.com/bridge/arbitrum/usdc/base/usdc/#bridgeTicket',
    bnbBridge: 'https://www.bitpont.com/bridge/evm-56/usdc/base/usdc/#bridgeTicket',
    solanaBridge: 'https://www.bitpont.com/bridge/solana/usdc/base/usdc/#bridgeTicket',
  },
  [CHAINS.AVALANCHE]: {
    chainId: 43114,
    network: 'Avalanche',
    native: 'AVAX',
    source: 'Base',
    contract: '0xb97ef9ef8734c71904d8002f8b6bc66dd9c48a6e',
    swap: 'https://www.bitpont.com/swap/avalanche/avax/usdc/',
    bridge: 'https://www.bitpont.com/bridge/base/usdc/avalanche/usdc/',
    bnbBridge: 'https://www.bitpont.com/bridge/evm-56/usdc/avalanche/usdc/#bridgeTicket',
    solanaBridge: 'https://www.bitpont.com/bridge/solana/usdc/avalanche/usdc/#bridgeTicket',
  },
} as const

export type Invoice = Pick<
  OrderType,
  | 'orderId'
  | 'network'
  | 'chainId'
  | 'crypto'
  | 'cryptoDecimals'
  | 'cryptoAmount'
  | 'orderStatus'
  | 'paid'
  | 'fundingEligible'
  | 'hash'
  | 'expirationAt'
  | 'destinationAddress'
>

export type FundingProps = {
  order: Invoice
  contract?: string
  refresh: () => Promise<Invoice | undefined>
}

// Check the stored invoice before the public response redacts pending payments.
export function canOfferFunding(invoice: {
  network: number
  chain_id: number
  crypto: string
  order_status: string
  paid: number
  hash: string | null
}) {
  return invoice.network === 1 &&
    (invoice.chain_id === CHAINS.BASE || invoice.chain_id === CHAINS.AVALANCHE) &&
    invoice.crypto === COINS.USDC &&
    invoice.order_status === 'Processing' &&
    invoice.paid === 2 &&
    (invoice.hash === null || invoice.hash === '')
}

export function fundingTarget(order: Invoice, contract?: string) {
  const target = order.chainId === CHAINS.BASE || order.chainId === CHAINS.AVALANCHE
    ? targets[order.chainId]
    : undefined
  if (
    !target ||
    order.network !== 1 ||
    order.crypto !== COINS.USDC ||
    order.cryptoDecimals !== 6 ||
    contract?.toLowerCase() !== target.contract ||
    order.orderStatus !== 'Processing' ||
    order.paid !== 2 ||
    order.fundingEligible !== true ||
    order.hash ||
    !/^0x[0-9a-fA-F]{40}$/.test(order.destinationAddress) ||
    /^0x0{40}$/.test(order.destinationAddress) ||
    order.destinationAddress.toLowerCase() === target.contract ||
    typeof order.cryptoAmount !== 'string' ||
    !/^(0|[1-9]\d{0,77})(\.\d{1,6})?$/.test(order.cryptoAmount)
  ) return

  const [whole, fraction = ''] = order.cryptoAmount.split('.')
  const required = BigInt(whole + fraction.padEnd(6, '0'))
  if (required <= BigInt(0) || required >= BigInt(2) ** BigInt(256)) return
  return { ...target, required }
}

export async function verifyFundingWindow({ order, contract, refresh }: FundingProps) {
  const started = Date.now()
  const until = Math.min(Date.parse(order.expirationAt), started + 15_000)
  if (!(until > started) || !fundingTarget(order, contract)) return
  const fresh = await refresh()
  if (
    fresh &&
    fundingTarget(fresh, contract) &&
    fresh.network === order.network &&
    fresh.chainId === order.chainId &&
    fresh.orderId === order.orderId &&
    fresh.destinationAddress === order.destinationAddress &&
    fresh.cryptoAmount === order.cryptoAmount &&
    fresh.expirationAt === order.expirationAt &&
    Date.now() < until
  ) return until
}

type BalanceSnapshot = { usdc: bigint; native: bigint | null }
type ReadBalance = (target: NonNullable<ReturnType<typeof fundingTarget>>) => Promise<BalanceSnapshot>

export async function checkFunding(props: FundingProps, readBalance: ReadBalance) {
  const target = fundingTarget(props.order, props.contract)
  if (!target) return
  const until = await verifyFundingWindow(props)
  if (!until) return
  const balance = await readBalance(target)
  if (Date.now() >= until || balance.usdc < BigInt(0)) return
  if (balance.usdc >= target.required) return { until, funded: true as const }
  return {
    until,
    funded: false as const,
    shortfall: target.required - balance.usdc,
    swap: balance.native !== null && balance.native > BigInt(0) ? target.swap : undefined,
    // Quote-only preview. Availability/execution must be checked on the hosted site.
    bridge: target.bridge,
    bnbBridge: target.bnbBridge,
    solanaBridge: target.solanaBridge,
  }
}

export type WalletProvider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>
}

// Only use read-only methods on the existing connected provider. Verify both
// the chain and the active account on either side of the balance reads.
export async function readFundingBalance(
  provider: WalletProvider,
  owner: string,
  target: NonNullable<ReturnType<typeof fundingTarget>>
): Promise<BalanceSnapshot> {
  if (!/^0x[0-9a-fA-F]{40}$/.test(owner) || /^0x0{40}$/.test(owner)) {
    throw new Error('Invalid wallet account')
  }
  async function checkContext() {
    const chain = await provider.request({ method: 'eth_chainId' })
    const accounts = await provider.request({ method: 'eth_accounts' })
    if (
      typeof chain !== 'string' || !/^0x[0-9a-f]+$/i.test(chain) ||
      BigInt(chain) !== BigInt(target.chainId) ||
      !Array.isArray(accounts) ||
      typeof accounts[0] !== 'string' ||
      accounts[0].toLowerCase() !== owner.toLowerCase()
    ) throw new Error('Wallet account or network changed')
  }

  await checkContext()
  // ERC-20 balanceOf(address) selector followed by the ABI-encoded owner.
  const data = '0x70a08231' + owner.slice(2).toLowerCase().padStart(64, '0')
  const result = await provider.request({
    method: 'eth_call',
    params: [{ to: target.contract, data }, 'latest'],
  })
  if (typeof result !== 'string' || !/^0x[0-9a-f]{64}$/i.test(result)) {
    throw new Error('Invalid token balance')
  }

  const native = await provider.request({
    method: 'eth_getBalance',
    params: [owner, 'latest'],
  }).catch(() => undefined)
  await checkContext()
  return {
    usdc: BigInt(result),
    native: typeof native === 'string' && /^0x[0-9a-f]{1,64}$/i.test(native) ? BigInt(native) : null,
  }
}
