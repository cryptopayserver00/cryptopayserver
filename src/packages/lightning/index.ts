import { LIGHTNINGNAME } from '@/packages/constants/blockchain/lightning'
import { LNDHUB } from './core/lndhub'
import lightningPayReq from 'bolt11'
import { LND } from './core/lnd'
import { CLIGHTNING } from './core/clightning'
import { BLINK } from './core/blink'
import { LNBITS } from './core/lnbits'
import { OPENNODE } from './core/opennode'

export type LightningInvoiceResult = {
  paymentRequest: string
  externalId?: string
}

export type LightningAuth = {
  macaroon?: string
  certthumbprint?: string
  rune?: string
  accessToken?: string
  /** Blink wallet id (stored in certthumbprint column) */
  walletId?: string
  /** OpenNode charge id (or other provider external id) */
  externalId?: string
}

/** HTTP probe URL for SSRF checks (never includes LNDhub login credentials). */
export function lightningProbeUrl(kind: string, server: string): string {
  if (
    String(kind).toUpperCase() === LIGHTNINGNAME.LNDHUB ||
    String(server).toLowerCase().startsWith('lndhub://')
  ) {
    return LNDHUB.parseServer(server).baseUrl
  }
  return /^https?:\/\//i.test(server) ? server : `https://${server}`
}

export class LIGHTNING {
  static async testConnection(
    name: LIGHTNINGNAME,
    server: string,
    macaroon?: string,
    certthumbprint?: string,
    rune?: string,
    accessToken?: string,
    walletId?: string
  ): Promise<[boolean, any?]> {
    switch (name) {
      case LIGHTNINGNAME.CLIGHTNING:
        return await CLIGHTNING.testConnection(server, rune)
      case LIGHTNINGNAME.LND:
        return await LND.testConnection(server, macaroon, certthumbprint)
      case LIGHTNINGNAME.LNDHUB:
        return await LNDHUB.testConnection(server)
      case LIGHTNINGNAME.BLINK:
        return await BLINK.testConnection(server, accessToken, walletId || certthumbprint)
      case LIGHTNINGNAME.LNBITS:
        return await LNBITS.testConnection(server, accessToken)
      case LIGHTNINGNAME.OPENNODE:
        return await OPENNODE.testConnection(server, accessToken)
      default:
        return [false]
    }
  }

  static async payInvoice(
    name: LIGHTNINGNAME,
    server: string,
    invoice: string,
    accessToken?: string,
    macaroon?: string,
    certthumbprint?: string,
    rune?: string
  ): Promise<boolean> {
    if (!invoice) return false

    switch (name) {
      case LIGHTNINGNAME.CLIGHTNING:
        return await CLIGHTNING.payInvoice(server, invoice, rune)
      case LIGHTNINGNAME.LND:
        return await LND.payInvoice(server, invoice, macaroon, certthumbprint)
      case LIGHTNINGNAME.LNDHUB:
        return await LNDHUB.payInvoice(server, invoice, accessToken)
      case LIGHTNINGNAME.BLINK:
        return await BLINK.payInvoice(server, invoice, accessToken, certthumbprint)
      case LIGHTNINGNAME.LNBITS:
        return await LNBITS.payInvoice(server, invoice, accessToken)
      case LIGHTNINGNAME.OPENNODE:
        return await OPENNODE.payInvoice(server, invoice, accessToken)
      default:
        return false
    }
  }

  /**
   * Create a BOLT11 invoice.
   * `amount` is always millisatoshis for every backend.
   */
  static async addInvoice(
    name: LIGHTNINGNAME,
    server: string,
    amount: number,
    description?: string,
    descriptionHash?: string,
    accessToken?: string,
    macaroon?: string,
    certthumbprint?: string,
    rune?: string
  ): Promise<LightningInvoiceResult> {
    switch (name) {
      case LIGHTNINGNAME.CLIGHTNING:
        return await CLIGHTNING.addInvoice(server, amount, description, descriptionHash, rune)
      case LIGHTNINGNAME.LND:
        return await LND.addInvoice(
          server,
          amount,
          description,
          descriptionHash,
          macaroon,
          certthumbprint
        )
      case LIGHTNINGNAME.LNDHUB:
        return await LNDHUB.addInvoice(server, amount, description, descriptionHash, accessToken)
      case LIGHTNINGNAME.BLINK:
        return await BLINK.addInvoice(
          server,
          amount,
          description,
          descriptionHash,
          accessToken,
          certthumbprint
        )
      case LIGHTNINGNAME.LNBITS:
        return await LNBITS.addInvoice(server, amount, description, descriptionHash, accessToken)
      case LIGHTNINGNAME.OPENNODE:
        return await OPENNODE.addInvoice(server, amount, description, descriptionHash, accessToken)
      default:
        return { paymentRequest: '' }
    }
  }

  static async getInvoiceStatus(
    name: LIGHTNINGNAME,
    server: string,
    invoice: string,
    accessToken?: string,
    macaroon?: string,
    certthumbprint?: string,
    rune?: string,
    externalId?: string
  ): Promise<boolean> {
    if (!invoice && !externalId) return false

    let paymentHash = ''
    if (invoice) {
      try {
        paymentHash = String(
          lightningPayReq.decode(invoice).tags.find((item) => item.tagName === 'payment_hash')
            ?.data || ''
        )
      } catch {
        paymentHash = ''
      }
    }

    switch (name) {
      case LIGHTNINGNAME.CLIGHTNING:
        if (!paymentHash) return false
        return await CLIGHTNING.getInvoiceStatus(server, paymentHash, rune)
      case LIGHTNINGNAME.LND:
        if (!paymentHash) return false
        return await LND.getInvoiceStatus(server, paymentHash, macaroon, certthumbprint)
      case LIGHTNINGNAME.LNDHUB:
        if (!paymentHash) return false
        return await LNDHUB.getInvoiceStatus(server, paymentHash, accessToken)
      case LIGHTNINGNAME.BLINK:
        if (!paymentHash) return false
        return await BLINK.getInvoiceStatus(server, paymentHash, accessToken)
      case LIGHTNINGNAME.LNBITS:
        if (!paymentHash) return false
        return await LNBITS.getInvoiceStatus(server, paymentHash, accessToken)
      case LIGHTNINGNAME.OPENNODE:
        return await OPENNODE.getInvoiceStatus(server, paymentHash, accessToken, externalId)
      default:
        return false
    }
  }

  static async getBalance(
    name: LIGHTNINGNAME,
    server: string,
    accessToken?: string,
    macaroon?: string,
    certthumbprint?: string,
    rune?: string
  ): Promise<number> {
    switch (name) {
      case LIGHTNINGNAME.CLIGHTNING:
        return await CLIGHTNING.getBalance(server, rune)
      case LIGHTNINGNAME.LND:
        return await LND.getBalance(server, macaroon, certthumbprint)
      case LIGHTNINGNAME.LNDHUB:
        return await LNDHUB.getBalance(server, accessToken)
      case LIGHTNINGNAME.BLINK:
        return await BLINK.getBalance(server, accessToken, certthumbprint)
      case LIGHTNINGNAME.LNBITS:
        return await LNBITS.getBalance(server, accessToken)
      case LIGHTNINGNAME.OPENNODE:
        return await OPENNODE.getBalance(server, accessToken)
      default:
        return 0
    }
  }
}
