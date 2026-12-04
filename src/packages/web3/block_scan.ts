import axios, { type AxiosInstance } from 'axios'

export interface BlockScanWalletType {
  address: string
  chain_id: number
}

export type SweepChainStatus = {
  chainId: number
  name: string
  networkName: string
  enabled: boolean
}

export type SweepStatus = {
  openSweepBlock: boolean
  sweepMainnet: boolean
  enabledChainIds: number[]
  chains: SweepChainStatus[]
}

export class BLOCKSCAN {
  /** Empty when unset — callers treat missing config as a soft failure (no silent SaaS fallback). */
  static get baseUrl(): string {
    const raw = String(process.env.BLOCKSCAN_BASE_URL || '').trim()
    return raw.replace(/\/$/, '')
  }

  /** Must match node `security.api-token` (sent as X-API-Token). */
  static get apiToken(): string {
    return String(process.env.BLOCKSCAN_API_TOKEN || process.env.NODE_API_TOKEN || '').trim()
  }

  static get isConfigured(): boolean {
    return Boolean(this.baseUrl)
  }

  static authHeaders(): Record<string, string> {
    const headers: Record<string, string> = { accept: 'application/json' }
    if (this.apiToken) headers['X-API-Token'] = this.apiToken
    return headers
  }

  static axiosInstance: AxiosInstance = (() => {
    // proxy:false — 本机 node(127.0.0.1) 不要走系统 http_proxy，否则易 502
    const instance = axios.create({ timeout: 50000, proxy: false })
    instance.interceptors.request.use((config) => {
      const token = BLOCKSCAN.apiToken
      if (token) {
        config.headers.set('X-API-Token', token)
      }
      if (!config.headers.get('accept')) {
        config.headers.set('accept', 'application/json')
      }
      return config
    })
    return instance
  })()

  static async bulkStoreUserWallet(bulk_storage: BlockScanWalletType[]): Promise<[boolean, any]> {
    try {
      if (!this.isConfigured) {
        return [false, null]
      }
      const url = this.baseUrl + '/bulkStoreUserWallet'

      if (!bulk_storage || bulk_storage.length <= 0) {
        return [false, null]
      }

      const response = await this.axiosInstance.post(url, {
        bulk_storage: bulk_storage,
      })

      if (response && response.data) {
        if (response.data.code === 10200) {
          return [true, null]
        } else if (response.data.code === 10500) {
          return [false, response.data.data.bulk_storage]
        }
      }

      return [false, null]
    } catch (e) {
      console.error(e)
      return [false, null]
    }
  }

  static async getFreeCoin(
    chainId: number,
    address: string,
    coin: string,
    amount: string
  ): Promise<{ hash: string; error?: string }> {
    try {
      if (!this.isConfigured) {
        return { hash: '', error: 'BLOCKSCAN_BASE_URL is not configured' }
      }
      const url = this.baseUrl + '/coinFree'
      const response: any = await this.axiosInstance.get(url, {
        params: {
          chain_id: chainId,
          address: address,
          coin: coin,
          amount: amount,
        },
      })

      if (response?.data?.code === 10200 && response.data.data?.hash) {
        return { hash: String(response.data.data.hash) }
      }

      const message =
        response?.data?.message ||
        response?.data?.msg ||
        'Faucet request failed'
      return { hash: '', error: String(message) }
    } catch (e: any) {
      console.error(e)
      const message =
        e?.response?.data?.message ||
        e?.message ||
        'Faucet request failed'
      return { hash: '', error: String(message) }
    }
  }

  /**
   * @deprecated Never expose node/BlockScan API URLs to browsers — they require X-API-Token.
   * Kept as a no-op so callers cannot accidentally open an authenticated endpoint.
   */
  static getBlockchainAddressTransactionUrl(_chainids: string, _address: string): string {
    return ''
  }

  static async getTransactionsByChainAndAddress(
    chainids?: string,
    addresses?: string,
    page?: number,
    pageSize?: number
  ): Promise<any> {
    try {
      if (!this.isConfigured) {
        return null
      }
      let findData: { [key: string]: any } = {}

      if (chainids) findData.chainids = chainids
      if (addresses) findData.addresses = addresses
      if (page) {
        findData.page = page
      } else {
        findData.page = 1
      }

      if (pageSize) {
        findData.page_size = pageSize
      } else {
        // Settlement may need more than the newest few txs on busy shared addresses.
        findData.page_size = 50
      }

      const url = this.baseUrl + '/getTransactionsByChainAndAddress'
      const response: any = await this.axiosInstance.get(url, {
        params: findData,
      })
      if (response && response.data && response.data.code === 10200) {
        return response.data.data
      }

      return null
    } catch (e) {
      console.error(e)
      return null
    }
  }

  static async getSweepStatus(): Promise<SweepStatus | null> {
    try {
      if (!this.isConfigured) {
        return null
      }
      const url = this.baseUrl + '/sweepStatus'
      const response: any = await this.axiosInstance.get(url)
      if (response?.data?.code === 10200 && response.data.data) {
        const data = response.data.data
        return {
          openSweepBlock: Boolean(data.open_sweep_block ?? data.openSweepBlock),
          sweepMainnet: Boolean(data.sweep_mainnet ?? data.sweepMainnet),
          enabledChainIds: Array.isArray(data.enabled_chain_ids)
            ? data.enabled_chain_ids.map((id: any) => Number(id)).filter((id: number) => Number.isFinite(id) && id > 0)
            : Array.isArray(data.enabledChainIds)
              ? data.enabledChainIds.map((id: any) => Number(id)).filter((id: number) => Number.isFinite(id) && id > 0)
              : [],
          chains: Array.isArray(data.chains)
            ? data.chains.map((item: any) => ({
                chainId: Number(item.chain_id ?? item.chainId),
                name: String(item.name || ''),
                networkName: String(item.network_name ?? item.networkName ?? ''),
                enabled: Boolean(item.enabled),
              }))
            : [],
        }
      }
      return null
    } catch (e) {
      console.error(e)
      return null
    }
  }
}
