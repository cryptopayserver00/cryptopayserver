import { CHAINS, ETHEREUM_CATEGORY_CHAINS } from '@/packages/constants/blockchain'
import { WEB3 } from '@/packages/web3'
import { normalizeEvmTxHash } from '@/packages/web3/chain/evm_erc20_transfer'
import { TRANSACTIONSTATUS } from '@/packages/web3/types'
import { BigAlmostEqualDecimals, BigIsPositive } from '@/utils/number'
import { resolveInvoiceCryptoDecimals } from '@/lib/security/invoice-price'

function addressesMatch(a: string, b: string): boolean {
  return a === b || a.toLowerCase() === b.toLowerCase()
}

/**
 * Verify a payout settlement tx on-chain.
 * SUCCESS + matching destination/amount/asset → ok.
 * PENDING / sparse explorer data → not_found (keep InProgress).
 * Wrong destination/amount/asset → mismatch (reject).
 */
export async function verifyPayoutOnChain(opts: {
  chainId: number
  network: number
  txHash: string
  destination: string
  crypto: string
  expectedAmount?: number | string | null
}): Promise<{ ok: true } | { ok: false; reason: 'not_found' | 'mismatch' }> {
  const chain = opts.chainId as CHAINS
  const txHash = ETHEREUM_CATEGORY_CHAINS.includes(chain)
    ? normalizeEvmTxHash(opts.txHash)
    : String(opts.txHash || '').trim()

  let detail: Awaited<ReturnType<typeof WEB3.getTransactionDetail>> | null = null
  try {
    detail = await WEB3.getTransactionDetail(opts.network === 1, chain, txHash)
  } catch {
    return { ok: false, reason: 'not_found' }
  }

  if (!detail?.hash) {
    return { ok: false, reason: 'not_found' }
  }

  if (!detail.to || detail.value === undefined || detail.value === null || detail.value === '') {
    return { ok: false, reason: 'not_found' }
  }

  if (!detail.status || detail.status === TRANSACTIONSTATUS.PENDING) {
    return { ok: false, reason: 'not_found' }
  }
  if (detail.status !== TRANSACTIONSTATUS.SUCCESS) {
    return { ok: false, reason: 'mismatch' }
  }

  if (!addressesMatch(String(detail.to), opts.destination)) {
    return { ok: false, reason: 'mismatch' }
  }

  if (opts.crypto) {
    if (!detail.asset) {
      return { ok: false, reason: 'not_found' }
    }
    if (String(detail.asset).toUpperCase() !== String(opts.crypto).toUpperCase()) {
      return { ok: false, reason: 'mismatch' }
    }
  }

  if (opts.expectedAmount != null && opts.expectedAmount !== '' && BigIsPositive(opts.expectedAmount)) {
    if (detail.value === undefined || detail.value === null || detail.value === '') {
      return { ok: false, reason: 'not_found' }
    }
    // Compare at on-chain token decimals (not float relative tol).
    const decimals = resolveInvoiceCryptoDecimals({
      crypto: opts.crypto,
      chainId: opts.chainId,
      network: opts.network,
    })
    if (!BigAlmostEqualDecimals(detail.value, opts.expectedAmount, decimals)) {
      return { ok: false, reason: 'mismatch' }
    }
  }

  return { ok: true }
}
