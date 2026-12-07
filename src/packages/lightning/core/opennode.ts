import axios from 'axios'
import lightningPayReq from 'bolt11'
import { LIGHTNINGNAME } from '@/packages/constants/blockchain/lightning'
import { SatoshisToBtc } from '@/utils/number'

// https://developers.opennode.com/reference/
export class OPENNODE {
  static lightningName = LIGHTNINGNAME.OPENNODE

  static axiosInstance = axios.create({
    timeout: 50000,
    maxRedirects: 0,
  })

  static parseServer(server: string): string {
    if (!server) return ''
    return server.slice(-1) === '/' ? server.slice(0, -1) : server
  }

  static headers(apiKey: string) {
    return {
      'Content-Type': 'application/json',
      Authorization: apiKey,
    }
  }

  static async testConnection(server: string, apiKey?: string): Promise<[boolean, any?]> {
    try {
      if (!apiKey) return [false]
      const baseUrl = this.parseServer(server)
      const response = await this.axiosInstance.get(`${baseUrl}/v1/account/balance`, {
        headers: this.headers(apiKey),
      })
      if (response.status === 200 && response.data?.data) {
        return [true, response.data.data]
      }
      return [false]
    } catch (e) {
      console.error(e)
      return [false]
    }
  }

  static async payInvoice(
    server: string,
    invoice: string,
    apiKey?: string,
    callbackUrl?: string
  ): Promise<boolean> {
    try {
      if (!apiKey || !invoice) return false
      const baseUrl = this.parseServer(server)
      const postData: { type: string; address: string; callback_url?: string } = {
        type: 'ln',
        address: invoice,
      }
      if (callbackUrl) postData.callback_url = callbackUrl
      const response = await this.axiosInstance.post(`${baseUrl}/v2/withdrawals`, postData, {
        headers: this.headers(apiKey),
      })
      if ((response.status === 200 || response.status === 201) && response.data?.data) {
        const status = String(response.data.data.status || '').toLowerCase()
        return status === 'confirmed' || status === 'pending' || status === 'processing'
      }
      return false
    } catch (e) {
      console.error(e)
      return false
    }
  }

  static async addInvoice(
    server: string,
    amountMsat: number,
    description?: string,
    _descriptionHash?: string,
    apiKey?: string,
    callbackUrl?: string
  ): Promise<{ paymentRequest: string; externalId?: string }> {
    try {
      if (!apiKey || !amountMsat) return { paymentRequest: '' }
      const baseUrl = this.parseServer(server)
      const amountSats = Math.max(1, Math.floor(amountMsat / 1000))
      const postData: {
        amount: number
        currency: string
        description?: string
        callback_url?: string
      } = {
        amount: amountSats,
        currency: 'BTC',
        description: description || undefined,
      }
      if (callbackUrl) postData.callback_url = callbackUrl

      const response = await this.axiosInstance.post(`${baseUrl}/v1/charges`, postData, {
        headers: this.headers(apiKey),
      })
      const charge = response.data?.data
      if ((response.status === 200 || response.status === 201) && charge) {
        return {
          paymentRequest: String(charge.lightning_invoice?.payreq || ''),
          externalId: charge.id ? String(charge.id) : undefined,
        }
      }
      return { paymentRequest: '' }
    } catch (e) {
      console.error(e)
      return { paymentRequest: '' }
    }
  }

  static async getInvoiceStatus(
    server: string,
    paymentHash: string,
    apiKey?: string,
    externalId?: string
  ): Promise<boolean> {
    try {
      if (!apiKey) return false
      const baseUrl = this.parseServer(server)

      if (externalId) {
        const response = await this.axiosInstance.get(
          `${baseUrl}/v1/charge/${encodeURIComponent(externalId)}`,
          { headers: this.headers(apiKey) }
        )
        const status = String(response.data?.data?.status || '').toLowerCase()
        return status === 'paid'
      }

      if (!paymentHash) return false

      // Fallback: scan recent charges and match payment hash from bolt11.
      const response = await this.axiosInstance.get(`${baseUrl}/v1/charges`, {
        headers: this.headers(apiKey),
        params: { page: 1, pageSize: 100 },
      })
      const charges = response.data?.data
      if (!Array.isArray(charges)) return false
      for (const charge of charges) {
        const payreq = charge?.lightning_invoice?.payreq
        if (!payreq) continue
        try {
          const hash = lightningPayReq
            .decode(payreq)
            .tags.find((item) => item.tagName === 'payment_hash')?.data
          if (String(hash) === String(paymentHash)) {
            return String(charge.status || '').toLowerCase() === 'paid'
          }
        } catch {
          continue
        }
      }
      return false
    } catch (e) {
      console.error(e)
      return false
    }
  }

  static async getBalance(server: string, apiKey?: string): Promise<number> {
    try {
      if (!apiKey) return 0
      const baseUrl = this.parseServer(server)
      const response = await this.axiosInstance.get(`${baseUrl}/v1/account/balance`, {
        headers: this.headers(apiKey),
      })
      if (response.status === 200 && response.data?.data?.balance) {
        // OpenNode BTC balance is reported in satoshis.
        return SatoshisToBtc(response.data.data.balance.BTC)
      }
      return 0
    } catch (e) {
      console.error(e)
      return 0
    }
  }
}
