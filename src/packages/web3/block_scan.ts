import axios, { type AxiosInstance } from 'axios'

export interface BlockScanWalletType {
  address: string
  chain_id: number
  source?: string
  account_ref?: string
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

export type NodeWalletAddressItem = {
  id: number
  address: string
  chain_id: number
  network_name: string
  source: string
  account_ref: string
  watch_from_height: number
  status: number // 1=watching, 2=unwatched
  created_at?: string
  updated_at?: string
}

export type NodeWalletAddressListResult = {
  wallets: NodeWalletAddressItem[]
  total: number
  page: number
  page_size: number
}

export type RiskScreenResult = {
  available: boolean
  action: 'allow' | 'review' | 'block' | 'unavailable'
  score: number
  labels: string[]
  reason: string
  source: string
  address: string
  normalized: string
  chain_id: number
  expires_at: number
}

export type RiskTxScreenResult = {
  available: boolean
  action: 'allow' | 'review' | 'block' | 'unavailable'
  from?: RiskScreenResult
  to?: RiskScreenResult
  hash?: string
}

export type RiskEntryItem = {
  id: number
  address: string
  normalized: string
  chain_id: number
  list_type: string
  source: string
  reason: string
  asset_hint: string
  status: number
}

export type RiskStatus = {
  enabled: boolean
  ofac_enabled: boolean
  ofac_ready: boolean
  ofac_count: number
  manual_count: number
  last_ofac_sync: string
  last_ofac_error: string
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

  /** Node stores account_ref in a varchar(64) column. */
  static cpsWalletAccountRef(userId: number, walletId: number): string {
    return `user_${userId}:wallet_${walletId}`.slice(0, 64)
  }

  static cpsCreate2AccountRef(storeId: number, orderId: number): string {
    return `store_${storeId}:order_${orderId}`.slice(0, 64)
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

      const payload = bulk_storage.map((item) => ({
        ...item,
        source: item.source || 'cps',
      }))

      const response = await this.axiosInstance.post(url, {
        bulk_storage: payload,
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

  static async listWalletAddresses(params: {
    chainId?: number
    address?: string
    source?: string
    accountRef?: string
    status?: number
    page?: number
    pageSize?: number
  }): Promise<{ ok: boolean; data?: NodeWalletAddressListResult; error?: string }> {
    try {
      if (!this.isConfigured) {
        return { ok: false, error: 'BLOCKSCAN_BASE_URL is not configured' }
      }
      const url = this.baseUrl + '/listWalletAddresses'
      const query: Record<string, any> = {
        page: params.page || 1,
        page_size: params.pageSize || 20,
      }
      if (params.chainId) query.chain_id = params.chainId
      if (params.address) query.address = params.address
      if (params.source) query.source = params.source
      if (params.accountRef) query.account_ref = params.accountRef
      if (params.status === 1 || params.status === 2) query.status = params.status

      const response: any = await this.axiosInstance.get(url, { params: query })
      if (response?.data?.code === 10200 && response.data.data) {
        const d = response.data.data
        return {
          ok: true,
          data: {
            wallets: Array.isArray(d.wallets) ? d.wallets : [],
            total: Number(d.total || 0),
            page: Number(d.page || query.page),
            page_size: Number(d.page_size || query.page_size),
          },
        }
      }
      return {
        ok: false,
        error: String(response?.data?.message || response?.data?.msg || 'Failed to list addresses'),
      }
    } catch (e: any) {
      console.error(e)
      return {
        ok: false,
        error: String(e?.response?.data?.message || e?.message || 'Failed to list addresses'),
      }
    }
  }

  static async setWalletAddressStatus(params: {
    id?: number
    chainId?: number
    address?: string
    status: 1 | 2
  }): Promise<{ ok: boolean; data?: NodeWalletAddressItem; error?: string }> {
    try {
      if (!this.isConfigured) {
        return { ok: false, error: 'BLOCKSCAN_BASE_URL is not configured' }
      }
      const url = this.baseUrl + '/setWalletAddressStatus'
      const response: any = await this.axiosInstance.post(url, {
        id: params.id || 0,
        chain_id: params.chainId || 0,
        address: params.address || '',
        status: params.status,
      })
      if (response?.data?.code === 10200) {
        return { ok: true, data: response.data.data }
      }
      return {
        ok: false,
        error: String(response?.data?.message || response?.data?.msg || 'Failed to update status'),
      }
    } catch (e: any) {
      console.error(e)
      return {
        ok: false,
        error: String(e?.response?.data?.message || e?.message || 'Failed to update status'),
      }
    }
  }

  static async deleteWalletAddress(params: {
    id?: number
    chainId?: number
    address?: string
  }): Promise<{ ok: boolean; data?: NodeWalletAddressItem; error?: string }> {
    try {
      if (!this.isConfigured) {
        return { ok: false, error: 'BLOCKSCAN_BASE_URL is not configured' }
      }
      const url = this.baseUrl + '/deleteWalletAddress'
      const response: any = await this.axiosInstance.post(url, {
        id: params.id || 0,
        chain_id: params.chainId || 0,
        address: params.address || '',
      })
      if (response?.data?.code === 10200) {
        return { ok: true, data: response.data.data }
      }
      return {
        ok: false,
        error: String(response?.data?.message || response?.data?.msg || 'Failed to delete address'),
      }
    } catch (e: any) {
      console.error(e)
      return {
        ok: false,
        error: String(e?.response?.data?.message || e?.message || 'Failed to delete address'),
      }
    }
  }

  static async screenAddress(params: {
    chainId: number
    address: string
  }): Promise<{ ok: boolean; data?: RiskScreenResult; error?: string }> {
    try {
      if (!this.isConfigured) {
        return { ok: false, error: 'BLOCKSCAN_BASE_URL is not configured' }
      }
      const response: any = await this.axiosInstance.post(this.baseUrl + '/risk/screenAddress', {
        chain_id: params.chainId,
        address: params.address,
      })
      if (response?.data?.code === 10200 && response.data.data) {
        return { ok: true, data: response.data.data as RiskScreenResult }
      }
      return {
        ok: false,
        error: String(response?.data?.message || 'Failed to screen address'),
      }
    } catch (e: any) {
      console.error(e)
      return {
        ok: false,
        error: String(e?.response?.data?.message || e?.message || 'Failed to screen address'),
      }
    }
  }

  static async screenTx(params: {
    chainId: number
    fromAddress?: string
    toAddress?: string
    hash?: string
  }): Promise<{ ok: boolean; data?: RiskTxScreenResult; error?: string }> {
    try {
      if (!this.isConfigured) {
        return { ok: false, error: 'BLOCKSCAN_BASE_URL is not configured' }
      }
      const response: any = await this.axiosInstance.post(this.baseUrl + '/risk/screenTx', {
        chain_id: params.chainId,
        from_address: params.fromAddress || '',
        to_address: params.toAddress || '',
        hash: params.hash || '',
      })
      if (response?.data?.code === 10200 && response.data.data) {
        return { ok: true, data: response.data.data as RiskTxScreenResult }
      }
      return {
        ok: false,
        error: String(response?.data?.message || 'Failed to screen transaction'),
      }
    } catch (e: any) {
      console.error(e)
      return {
        ok: false,
        error: String(e?.response?.data?.message || e?.message || 'Failed to screen transaction'),
      }
    }
  }

  static async getRiskStatus(): Promise<{ ok: boolean; data?: RiskStatus; error?: string }> {
    try {
      if (!this.isConfigured) {
        return { ok: false, error: 'BLOCKSCAN_BASE_URL is not configured' }
      }
      const response: any = await this.axiosInstance.get(this.baseUrl + '/risk/status')
      if (response?.data?.code === 10200 && response.data.data) {
        return { ok: true, data: response.data.data as RiskStatus }
      }
      return { ok: false, error: String(response?.data?.message || 'Failed to load risk status') }
    } catch (e: any) {
      return {
        ok: false,
        error: String(e?.response?.data?.message || e?.message || 'Failed to load risk status'),
      }
    }
  }

  static async listRiskEntries(params: {
    chainId?: number
    address?: string
    listType?: string
    source?: string
    page?: number
    pageSize?: number
  }): Promise<{ ok: boolean; data?: { entries: RiskEntryItem[]; total: number; page: number; page_size: number }; error?: string }> {
    try {
      if (!this.isConfigured) {
        return { ok: false, error: 'BLOCKSCAN_BASE_URL is not configured' }
      }
      const query: Record<string, any> = {
        page: params.page || 1,
        page_size: params.pageSize || 20,
      }
      if (params.chainId) query.chain_id = params.chainId
      if (params.address) query.address = params.address
      if (params.listType) query.list_type = params.listType
      if (params.source) query.source = params.source
      const response: any = await this.axiosInstance.get(this.baseUrl + '/risk/entries', { params: query })
      if (response?.data?.code === 10200 && response.data.data) {
        return { ok: true, data: response.data.data }
      }
      return { ok: false, error: String(response?.data?.message || 'Failed to list risk entries') }
    } catch (e: any) {
      return {
        ok: false,
        error: String(e?.response?.data?.message || e?.message || 'Failed to list risk entries'),
      }
    }
  }

  static async upsertRiskEntry(params: {
    chainId?: number
    address: string
    listType: string
    reason?: string
  }): Promise<{ ok: boolean; data?: RiskEntryItem; error?: string }> {
    try {
      if (!this.isConfigured) {
        return { ok: false, error: 'BLOCKSCAN_BASE_URL is not configured' }
      }
      const response: any = await this.axiosInstance.post(this.baseUrl + '/risk/entries', {
        chain_id: params.chainId || 0,
        address: params.address,
        list_type: params.listType,
        reason: params.reason || '',
      })
      if (response?.data?.code === 10200 && response.data.data) {
        return { ok: true, data: response.data.data as RiskEntryItem }
      }
      return { ok: false, error: String(response?.data?.message || 'Failed to save risk entry') }
    } catch (e: any) {
      return {
        ok: false,
        error: String(e?.response?.data?.message || e?.message || 'Failed to save risk entry'),
      }
    }
  }

  static async deleteRiskEntry(params: {
    id?: number
    chainId?: number
    address?: string
  }): Promise<{ ok: boolean; error?: string }> {
    try {
      if (!this.isConfigured) {
        return { ok: false, error: 'BLOCKSCAN_BASE_URL is not configured' }
      }
      const response: any = await this.axiosInstance.post(this.baseUrl + '/risk/entries/delete', {
        id: params.id || 0,
        chain_id: params.chainId || 0,
        address: params.address || '',
      })
      if (response?.data?.code === 10200) return { ok: true }
      return { ok: false, error: String(response?.data?.message || 'Failed to delete risk entry') }
    } catch (e: any) {
      return {
        ok: false,
        error: String(e?.response?.data?.message || e?.message || 'Failed to delete risk entry'),
      }
    }
  }

  static async syncRiskOfac(): Promise<{ ok: boolean; data?: RiskStatus; error?: string }> {
    try {
      if (!this.isConfigured) {
        return { ok: false, error: 'BLOCKSCAN_BASE_URL is not configured' }
      }
      const response: any = await this.axiosInstance.post(this.baseUrl + '/risk/ofac/sync', {})
      if (response?.data?.code === 10200 && response.data.data) {
        return { ok: true, data: response.data.data as RiskStatus }
      }
      return { ok: false, error: String(response?.data?.message || 'Failed to sync OFAC list') }
    } catch (e: any) {
      return {
        ok: false,
        error: String(e?.response?.data?.message || e?.message || 'Failed to sync OFAC list'),
      }
    }
  }
}
