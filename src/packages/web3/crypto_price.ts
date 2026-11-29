import { BLOCKSCAN } from './block_scan'
import { CURRENCY, normalizePriceSource } from '@/packages/constants/store'

/**
 * 统一经 node `/api/cryptoPrice` 取价（node 定时拉取并缓存；按 preferred source 优先，失败降级）。
 * 返回形态与 CoinGecko simple/price 一致：`{ [id]: { [currency]: number, ... } }`。
 */
export class CRYPTOPRICE {
  /** Normalize store / UI currency into a CoinGecko vs_currency key. */
  static resolveVsCurrency(currency?: string | null): string {
    const raw = String(currency || '').trim().toUpperCase()
    if (raw && (CURRENCY as readonly string[]).includes(raw)) {
      return raw.toLowerCase()
    }
    return 'usd'
  }

  /** Pick price / market fields for a vs currency from a CoinGecko-shaped object. */
  static pickVsFields(priceData: Record<string, any> | null | undefined, currency?: string | null) {
    const vs = this.resolveVsCurrency(currency)
    const data = priceData || {}
    // Never silently fall back to USD for other fiats — that makes CNY dashboards look like USD.
    const price = data[vs]
    const marketCap = data[`${vs}_market_cap`]
    const vol24h = data[`${vs}_24h_vol`]
    const change24h = data[`${vs}_24h_change`]
    return {
      vs,
      price: String(price ?? 0),
      marketCap: String(marketCap ?? 0),
      vol24h: String(vol24h ?? 0),
      change24h: String(change24h ?? 0),
      lastUpdatedAt: Number(data.last_updated_at ?? 0),
    }
  }

  static async getCryptoPrice(
    ids: string,
    currency: string,
    priceSource?: string | null
  ): Promise<any> {
    if (!BLOCKSCAN.isConfigured) {
      throw new Error('BLOCKSCAN_BASE_URL is not configured')
    }
    if (!BLOCKSCAN.apiToken) {
      throw new Error('BLOCKSCAN_API_TOKEN is not configured')
    }

    const vs = String(currency || 'usd').toLowerCase()
    const idList = String(ids || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const uniqueIds = Array.from(new Set(idList)).join(',')
    const source = normalizePriceSource(priceSource)

    try {
      const url = `${BLOCKSCAN.baseUrl}/cryptoPrice`
      const params: Record<string, string> = {
        ids: uniqueIds,
        currency: vs,
        format: 'gecko',
      }
      if (source) {
        params.source = source
      }

      const response = await BLOCKSCAN.axiosInstance.get(url, {
        params,
        // 避免本机 http_proxy 把 127.0.0.1 打到代理导致 502
        proxy: false,
      })

      if (response?.data?.code === 10200 && response.data.data) {
        return response.data.data
      }

      const message = response?.data?.message || 'can not get the crypto price from node'
      throw new Error(message)
    } catch (e) {
      console.error(e)
      throw new Error('can not get the crypto price')
    }
  }

  /** @deprecated use getCryptoPrice */
  static async getCryptoPriceByCoinGecko(
    ids: string,
    currency: string,
    priceSource?: string | null
  ): Promise<any> {
    return this.getCryptoPrice(ids, currency, priceSource)
  }
}
