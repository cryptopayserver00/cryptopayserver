import axios from 'axios'
import { LIGHTNINGNAME } from '@/packages/constants/blockchain/lightning'
import { MsatoshisToBtc } from '@/utils/number'

// https://github.com/lnbits/lnbits
export class LNBITS {
  static lightningName = LIGHTNINGNAME.LNBITS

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
      'X-Api-Key': apiKey,
    }
  }

  static async testConnection(server: string, apiKey?: string): Promise<[boolean, any?]> {
    try {
      if (!apiKey) return [false]
      const baseUrl = this.parseServer(server)
      const response = await this.axiosInstance.get(`${baseUrl}/api/v1/wallet`, {
        headers: this.headers(apiKey),
      })
      if (response.status === 200 && response.data) {
        return [true, { name: response.data.name, balance: response.data.balance }]
      }
      return [false]
    } catch (e) {
      console.error(e)
      return [false]
    }
  }

  static async payInvoice(server: string, invoice: string, apiKey?: string): Promise<boolean> {
    try {
      if (!apiKey || !invoice) return false
      const baseUrl = this.parseServer(server)
      const response = await this.axiosInstance.post(
        `${baseUrl}/api/v1/payments`,
        { out: true, bolt11: invoice },
        { headers: this.headers(apiKey) }
      )
      if (response.status === 200 || response.status === 201) {
        return Boolean(response.data?.payment_hash || response.data?.checking_id || response.data?.bolt11)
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
    descriptionHash?: string,
    apiKey?: string
  ): Promise<{ paymentRequest: string; externalId?: string }> {
    try {
      if (!apiKey || !amountMsat) return { paymentRequest: '' }
      const baseUrl = this.parseServer(server)
      const amountSats = Math.max(1, Math.floor(amountMsat / 1000))
      const body: Record<string, unknown> = {
        out: false,
        amount: amountSats,
      }
      if (descriptionHash) {
        body.description_hash = descriptionHash
      } else if (description) {
        body.memo = description
      }
      const response = await this.axiosInstance.post(`${baseUrl}/api/v1/payments`, body, {
        headers: this.headers(apiKey),
      })
      if ((response.status === 200 || response.status === 201) && response.data) {
        return {
          paymentRequest: String(response.data.payment_request || response.data.bolt11 || ''),
          externalId: response.data.payment_hash ? String(response.data.payment_hash) : undefined,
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
    apiKey?: string
  ): Promise<boolean> {
    try {
      if (!apiKey || !paymentHash) return false
      const baseUrl = this.parseServer(server)
      const response = await this.axiosInstance.get(
        `${baseUrl}/api/v1/payments/${encodeURIComponent(paymentHash)}`,
        { headers: this.headers(apiKey) }
      )
      if (response.status === 200 && response.data) {
        return response.data.paid === true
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
      const response = await this.axiosInstance.get(`${baseUrl}/api/v1/wallet`, {
        headers: this.headers(apiKey),
      })
      if (response.status === 200 && response.data) {
        // LNBits reports wallet balance in millisatoshis.
        return MsatoshisToBtc(response.data.balance)
      }
      return 0
    } catch (e) {
      console.error(e)
      return 0
    }
  }
}
