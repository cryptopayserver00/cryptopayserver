import axios from 'axios'
import { LIGHTNINGNAME } from '@/packages/constants/blockchain/lightning'
import { SatoshisToBtc } from '@/utils/number'

// https://dev.blink.sv/
export class BLINK {
  static lightningName = LIGHTNINGNAME.BLINK

  static axiosInstance = axios.create({
    timeout: 50000,
    maxRedirects: 0,
  })

  static parseServer(server: string): string {
    if (!server) return ''
    return server.slice(-1) === '/' ? server.slice(0, -1) : server
  }

  static async graphql(
    server: string,
    apiKey: string,
    query: string,
    variables: Record<string, unknown> = {}
  ): Promise<any | null> {
    try {
      if (!server || !apiKey) return null
      const baseUrl = this.parseServer(server)
      const response = await this.axiosInstance.post(
        baseUrl,
        { query, variables },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-API-KEY': apiKey,
          },
        }
      )
      if (response.status !== 200 || !response.data) return null
      if (Array.isArray(response.data.errors) && response.data.errors.length > 0) {
        console.error('Blink GraphQL errors', response.data.errors)
        return null
      }
      return response.data.data
    } catch (e) {
      console.error(e)
      return null
    }
  }

  static async testConnection(
    server: string,
    apiKey?: string,
    walletId?: string
  ): Promise<[boolean, any?]> {
    try {
      if (!apiKey || !walletId) return [false]
      const wallet = await this.getWalletInfoById(server, apiKey, walletId)
      if (!wallet) return [false]
      return [true, { walletId: wallet.id, walletCurrency: wallet.walletCurrency }]
    } catch (e) {
      console.error(e)
      return [false]
    }
  }

  static async payInvoice(
    server: string,
    invoice: string,
    apiKey?: string,
    walletId?: string
  ): Promise<boolean> {
    try {
      if (!apiKey || !walletId || !invoice) return false
      const data = await this.graphql(
        server,
        apiKey,
        `mutation LnInvoicePaymentSend($input: LnInvoicePaymentInput!) {
          lnInvoicePaymentSend(input: $input) {
            status
            errors { message path code }
          }
        }`,
        { input: { paymentRequest: invoice, walletId } }
      )
      const status = data?.lnInvoicePaymentSend?.status
      return status === 'SUCCESS' || status === 'ALREADY_PAID' || status === 'PENDING'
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
    walletId?: string
  ): Promise<{ paymentRequest: string; externalId?: string }> {
    try {
      if (!apiKey || !walletId || !amountMsat) {
        return { paymentRequest: '' }
      }
      const amountSats = Math.max(1, Math.floor(amountMsat / 1000))
      const data = await this.graphql(
        server,
        apiKey,
        `mutation LnInvoiceCreate($input: LnInvoiceCreateInput!) {
          lnInvoiceCreate(input: $input) {
            errors { message }
            invoice { paymentRequest paymentHash satoshis }
          }
        }`,
        {
          input: {
            walletId,
            amount: amountSats,
            memo: description || undefined,
          },
        }
      )
      const payload = data?.lnInvoiceCreate
      if (payload?.errors?.length) {
        console.error('Blink lnInvoiceCreate errors', payload.errors)
        return { paymentRequest: '' }
      }
      const paymentRequest = String(payload?.invoice?.paymentRequest || '')
      const externalId = payload?.invoice?.paymentHash
        ? String(payload.invoice.paymentHash)
        : undefined
      return { paymentRequest, externalId }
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
      const data = await this.graphql(
        server,
        apiKey,
        `query LnInvoicePaymentStatusByHash($input: LnInvoicePaymentStatusByHashInput!) {
          lnInvoicePaymentStatusByHash(input: $input) {
            paymentHash
            status
          }
        }`,
        { input: { paymentHash } }
      )
      const status = data?.lnInvoicePaymentStatusByHash?.status
      return status === 'PAID'
    } catch (e) {
      console.error(e)
      return false
    }
  }

  static async getBalance(
    server: string,
    apiKey?: string,
    walletId?: string
  ): Promise<number> {
    try {
      if (!apiKey || !walletId) return 0
      const wallet = await this.getWalletInfoById(server, apiKey, walletId)
      if (!wallet) return 0
      // Blink wallet balance is in satoshis for BTC wallets.
      return SatoshisToBtc(wallet.balance)
    } catch (e) {
      console.error(e)
      return 0
    }
  }

  static async getWalletInfoById(
    server: string,
    apiKey: string,
    walletId: string
  ): Promise<{ id: string; walletCurrency: string; balance: number } | null> {
    try {
      const data = await this.graphql(
        server,
        apiKey,
        `query Me {
          me {
            defaultAccount {
              wallets { id walletCurrency balance }
            }
          }
        }`
      )
      const wallets = (data?.me?.defaultAccount?.wallets || []) as Array<{
        id: string
        walletCurrency: string
        balance: number
      }>
      const wallet = wallets.find((w) => w.id === walletId)
      return wallet || null
    } catch (e) {
      console.error(e)
      return null
    }
  }
}
