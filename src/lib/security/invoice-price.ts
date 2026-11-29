import { COINGECKO_IDS } from '@/packages/constants'
import { BLOCKCHAINNAMES, COINS } from '@/packages/constants/blockchain'
import { WEB3 } from '@/packages/web3'
import { CRYPTOPRICE } from '@/packages/web3/crypto_price'
import {
  BigDiv,
  BigIsPositive,
  FormatCryptoAmount,
  GetDisplayDecimalsForSymbol,
  RoundToTokenDecimals,
} from '@/utils/number'
import { FindTokenByChainIdsAndSymbol } from '@/utils/web3'
import Big from 'big.js'

const RATE_TOLERANCE = '0.025' // 2.5%

export type InvoicePriceResult =
  | { ok: true; rate: string; cryptoAmount: string; decimals: number }
  | { ok: false; message: string }

/** Resolve on-chain token decimals for invoice payable amount. */
export function resolveInvoiceCryptoDecimals(params: {
  crypto: string
  chainId?: number
  network?: number
}): number {
  const { crypto, chainId, network } = params
  if (chainId && network) {
    try {
      const token = FindTokenByChainIdsAndSymbol(
        WEB3.getChainIds(network === 1, chainId),
        crypto as COINS
      )
      if (token && Number.isFinite(Number(token.decimals)) && Number(token.decimals) >= 0) {
        return Number(token.decimals)
      }
    } catch {
      // fall through
    }
  }

  const symbol = String(crypto || '').trim().toLowerCase()
  for (const chain of BLOCKCHAINNAMES) {
    const hit = chain.coins?.find(
      (c) =>
        String(c.symbol || '').toLowerCase() === symbol ||
        String(c.name || '').toLowerCase() === symbol
    )
    if (hit && Number.isFinite(Number(hit.decimals)) && Number(hit.decimals) >= 0) {
      return Number(hit.decimals)
    }
  }

  return GetDisplayDecimalsForSymbol(crypto, 8)
}

/**
 * Recompute fiat→crypto via node cryptoPrice cache and reject client-supplied
 * rate / crypto_amount that drift beyond tolerance (prevents underpayment).
 * Payable crypto amount is rounded UP to token decimals so on-chain transfers can match.
 */
export async function resolveAndValidateInvoicePrice(params: {
  crypto: string
  currency: string
  amount: number | string
  clientRate: number | string
  clientCryptoAmount: number | string
  chainId?: number
  network?: number
  priceSource?: string | null
}): Promise<InvoicePriceResult> {
  const {
    crypto,
    currency,
    amount,
    clientRate,
    clientCryptoAmount,
    chainId,
    network,
    priceSource,
  } = params

  if (!BigIsPositive(amount)) {
    return { ok: false, message: 'Invalid amount' }
  }
  if (!BigIsPositive(clientRate) || !BigIsPositive(clientCryptoAmount)) {
    return { ok: false, message: 'Invalid rate or crypto amount' }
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
    // Persist / settle at on-chain precision (ceil so fiat value is covered).
    const expectedRounded = RoundToTokenDecimals(expectedCrypto.toString(), decimals, 'up')
    const clientRounded = RoundToTokenDecimals(String(clientCryptoAmount), decimals, 'up')

    const rateDrift = new Big(String(clientRate)).minus(marketRate).abs().div(marketRate)
    const amountDrift = new Big(clientRounded)
      .minus(expectedRounded)
      .abs()
      .div(expectedRounded)

    if (rateDrift.gt(RATE_TOLERANCE) || amountDrift.gt(RATE_TOLERANCE)) {
      return { ok: false, message: 'Rate or crypto amount out of date' }
    }

    return {
      ok: true,
      rate: FormatCryptoAmount(marketRate.toString(), 12),
      cryptoAmount: expectedRounded,
      decimals,
    }
  } catch {
    return { ok: false, message: 'Invalid rate or crypto amount' }
  }
}
