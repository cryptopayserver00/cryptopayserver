import { COINGECKO_IDS } from '@/packages/constants'
import { COINS } from '@/packages/constants/blockchain'
import { CRYPTOPRICE } from '@/packages/web3/crypto_price'
import { BigDiv, BigIsPositive, FormatCryptoAmount, RoundToTokenDecimals } from '@/utils/number'
import { resolveInvoiceCryptoDecimals } from '@/lib/security/invoice-price'
import Big from 'big.js'

export type PayoutPriceResult =
  | { ok: true; rate: string; cryptoAmount: string; decimals: number }
  | { ok: false; message: string }

/**
 * Fiat claim → crypto payout amount at on-chain token decimals.
 * Rounds UP so the claimant's fiat value is covered (mirrors invoice payable ceil).
 */
export async function resolvePayoutCryptoAmount(params: {
  crypto: string
  currency: string
  amount: number | string
  chainId: number
  network: number
  priceSource?: string | null
}): Promise<PayoutPriceResult> {
  const { crypto, currency, amount, chainId, network, priceSource } = params

  if (!BigIsPositive(amount)) {
    return { ok: false, message: 'Invalid amount' }
  }

  const geckoId = COINGECKO_IDS[crypto as COINS]
  if (!geckoId) {
    return { ok: false, message: 'Unsupported crypto' }
  }

  const vs = String(currency).toLowerCase()
  let market: any
  try {
    market = await CRYPTOPRICE.getCryptoPrice(geckoId, vs, priceSource)
  } catch {
    return { ok: false, message: 'Unable to fetch market rate' }
  }

  const marketRateRaw = market?.[geckoId]?.[vs]
  if (!BigIsPositive(marketRateRaw ?? 0)) {
    return { ok: false, message: 'Unable to fetch market rate' }
  }

  try {
    const decimals = resolveInvoiceCryptoDecimals({ crypto, chainId, network })
    const marketRate = new Big(String(marketRateRaw))
    const expectedCrypto = new Big(BigDiv(String(amount), marketRate.toString()))
    const cryptoAmount = RoundToTokenDecimals(expectedCrypto.toString(), decimals, 'up')

    if (!BigIsPositive(cryptoAmount)) {
      return { ok: false, message: 'Computed crypto amount is zero' }
    }

    return {
      ok: true,
      rate: FormatCryptoAmount(marketRate.toString(), 12),
      cryptoAmount,
      decimals,
    }
  } catch {
    return { ok: false, message: 'Invalid payout price' }
  }
}

/** Format a stored payout crypto_amount at token decimals for API/UI. */
export function formatPayoutCryptoAmount(
  amount: string | number | null | undefined,
  decimals: number
): string | null {
  if (amount == null || amount === '') return null
  try {
    const fixed = RoundToTokenDecimals(amount, decimals, 'halfUp')
    return fixed.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '') || '0'
  } catch {
    return null
  }
}
