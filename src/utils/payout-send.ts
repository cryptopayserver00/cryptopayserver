import { COINGECKO_IDS } from '@/packages/constants'
import { COINS } from '@/packages/constants/blockchain'
import axios from '@/utils/http/axios'
import { Http } from '@/utils/http/http'
import { BigDiv, BigIsPositive, RoundToTokenDecimals } from '@/utils/number'
import { resolveInvoiceTokenDecimals } from '@/utils/invoice-format'

export type PayoutApiData = {
  address?: string
  crypto?: string
  currency?: string
  amount?: string | number
  cryptoAmount?: string | number | null
  crypto_amount?: string | number | null
  cryptoDecimals?: number
  chainId?: number
  network?: number
  priceSource?: string | null
}

/**
 * Resolve token decimals from payout API payload (or chain/network fallback).
 */
export function payoutTokenDecimals(
  data: PayoutApiData,
  fallback?: { chainId?: number; network?: number }
): number {
  if (Number.isFinite(Number(data.cryptoDecimals)) && Number(data.cryptoDecimals) >= 0) {
    return Number(data.cryptoDecimals)
  }
  const chainId = Number(data.chainId ?? fallback?.chainId)
  const network = Number(data.network ?? fallback?.network)
  if (data.crypto && Number.isFinite(chainId) && chainId > 0 && Number.isFinite(network) && network > 0) {
    return resolveInvoiceTokenDecimals(String(data.crypto), chainId, network)
  }
  return 8
}

/**
 * Prefer stored crypto_amount at token decimals; otherwise derive fiat/rate with ceil.
 */
export async function resolvePayoutSendAmount(
  data: PayoutApiData,
  fallback?: { chainId?: number; network?: number }
): Promise<{ ok: true; amount: string; decimals: number } | { ok: false; message: string }> {
  const decimals = payoutTokenDecimals(data, fallback)
  const stored = data.cryptoAmount ?? data.crypto_amount

  if (stored != null && stored !== '' && BigIsPositive(stored)) {
    return {
      ok: true,
      amount: RoundToTokenDecimals(stored, decimals, 'halfUp'),
      decimals,
    }
  }

  const crypto = String(data.crypto || '')
  const currency = String(data.currency || '')
  const ids = COINGECKO_IDS[crypto as COINS]
  if (!ids) {
    return { ok: false, message: 'Unsupported payout crypto' }
  }

  try {
    const rate_response: any = await axios.get(Http.find_crypto_price, {
      params: {
        ids,
        currency,
        source: data.priceSource || undefined,
      },
    })
    if (!rate_response.result) {
      return { ok: false, message: 'Could not resolve payout amount from market rate' }
    }
    const rate = Number(rate_response.data?.[ids]?.[currency.toLowerCase()])
    if (!Number.isFinite(rate) || rate <= 0) {
      return { ok: false, message: 'Could not resolve payout amount from market rate' }
    }
    const amount = RoundToTokenDecimals(
      BigDiv(String(data.amount ?? 0), String(rate)),
      decimals,
      'up'
    )
    if (!BigIsPositive(amount)) {
      return { ok: false, message: 'Invalid payout amount' }
    }
    return { ok: true, amount, decimals }
  } catch {
    return { ok: false, message: 'Could not resolve payout amount from market rate' }
  }
}
