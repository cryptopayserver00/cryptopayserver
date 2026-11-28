import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { WEB3 } from '@/packages/web3'
import { CHAINS, COINS } from '@/packages/constants/blockchain'
import { CRYPTOPRICE } from '@/packages/web3/crypto_price'
import { COINGECKO_IDS, CURRENCY, CURRENCY_SYMBOLS } from '@/packages/constants'
import {
  BigAdd,
  BigIsPositive,
  BigMul,
  FormatCryptoAmount,
  GetDisplayDecimalsForSymbol,
} from '@/utils/number'
import { FindChainNamesByChains, FindTokenByChainIdsAndSymbol } from '@/utils/web3'
import { prisma } from '@/lib/prisma'
import { assertStoreOwnedByUser, forbidden, rateLimit, requireOwnedWallet } from '@/lib/auth'

function resolveDisplayDecimals(chainIds: number, coin: string): number {
  try {
    const meta = FindTokenByChainIdsAndSymbol(chainIds as any, coin as COINS)
    if (meta?.displayDecimals != null && Number.isFinite(meta.displayDecimals)) {
      return meta.displayDecimals
    }
  } catch {
    // fall through
  }
  return GetDisplayDecimalsForSymbol(coin)
}

type BalanceRow = {
  chainId: number
  chainName: string
  coin: string
  amount: string
  fiatBalance: string
  price: string
  twentyFourHChange: string
  address: string
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const ownedWallet = await requireOwnedWallet(req, res, req.query.wallet_id)
    if (!ownedWallet) return

    if (
      !(await rateLimit(req, res, {
        scope: 'rl-find_wallet_balances_summary',
        limit: 60,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const storeId = Number(req.query.store_id)
    if (!storeId) {
      return res.status(200).json({ message: 'Invalid storeId', result: false, data: null })
    }

    if (!(await assertStoreOwnedByUser(storeId, ownedWallet.userId))) {
      return forbidden(res)
    }

    const network = Number(req.query.network)
    if (!network) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    const isMainnet = network === 1
    const currency = CURRENCY[0]
    const currencySymbol = CURRENCY_SYMBOLS[currency] ?? '$'

    const settings = await prisma.payment_settings.findMany({
      where: {
        store_id: storeId,
        network,
        status: 1,
      },
      select: {
        chain_id: true,
        current_used_address_id: true,
      },
    })

    if (!settings.length) {
      return res.status(200).json({
        message: '',
        result: true,
        data: {
          rows: [],
          totalBalance: '0',
          currency,
          currencySymbol,
        },
      })
    }

    const addressIds = Array.from(
      new Set(settings.map((s) => s.current_used_address_id).filter(Boolean))
    )
    const addresses = await prisma.addresses.findMany({
      where: {
        id: { in: addressIds },
        wallet_id: ownedWallet.walletId,
        user_id: ownedWallet.userId,
        status: 1,
      },
      select: { id: true, address: true },
    })
    const addressById = new Map(addresses.map((a) => [a.id, a.address]))

    const chainJobs = settings
      .map((setting) => {
        const address = addressById.get(setting.current_used_address_id)
        if (!address) return null
        return { chainId: setting.chain_id as CHAINS, address }
      })
      .filter(Boolean) as { chainId: CHAINS; address: string }[]

    // De-dupe identical chain+address pairs.
    const uniqueJobs = Array.from(
      new Map(chainJobs.map((j) => [`${j.chainId}:${j.address}`, j])).values()
    )

    const balanceResults = await Promise.all(
      uniqueJobs.map(async (job) => {
        try {
          const balance = await WEB3.getAssetBalance(isMainnet, job.chainId, job.address)
          return { ...job, balance }
        } catch (e) {
          console.error(`balance summary failed chain=${job.chainId}`, e)
          return { ...job, balance: {} as Record<string, string> }
        }
      })
    )

    const geckoIds = new Set<string>()
    for (const result of balanceResults) {
      for (const [coin, amount] of Object.entries(result.balance || {})) {
        if (!BigIsPositive(String(amount ?? '0'))) continue
        const id = COINGECKO_IDS[coin as COINS]
        if (id) geckoIds.add(id)
      }
    }

    const ids = Array.from(geckoIds)
    const cryptoPrice =
      ids.length > 0
        ? await CRYPTOPRICE.getCryptoPriceByCoinGecko(
            ids.length > 1 ? ids.join(',') : ids[0],
            currency
          )
        : {}

    const rows: BalanceRow[] = []
    let totalBalance = '0'

    for (const result of balanceResults) {
      const chainIds = WEB3.getChainIds(isMainnet, result.chainId)
      const chainName = FindChainNamesByChains(result.chainId) || String(result.chainId)

      for (const [coin, rawAmount] of Object.entries(result.balance || {})) {
        const amountStr = String(rawAmount ?? '0')
        if (!BigIsPositive(amountStr)) continue

        const priceData = cryptoPrice[COINGECKO_IDS[coin as COINS]] || {}
        const price = String(priceData.usd ?? 0)
        const displayDecimals = resolveDisplayDecimals(chainIds, coin)
        const fiatBalance = FormatCryptoAmount(BigMul(amountStr, price), 2)
        const quantity = FormatCryptoAmount(amountStr, displayDecimals)

        totalBalance = BigAdd(totalBalance, fiatBalance)

        rows.push({
          chainId: result.chainId,
          chainName,
          coin,
          amount: quantity,
          fiatBalance,
          price: FormatCryptoAmount(price, 8),
          twentyFourHChange: FormatCryptoAmount(priceData.usd_24h_change ?? 0, 2),
          address: result.address,
        })
      }
    }

    rows.sort((a, b) => Number(b.fiatBalance) - Number(a.fiatBalance))

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        rows,
        totalBalance: FormatCryptoAmount(totalBalance, 2),
        currency,
        currencySymbol,
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
