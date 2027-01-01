import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { WEB3 } from '@/packages/web3'
import { FindTokenByChainIdsAndSymbol } from '@/utils/web3'
import { COINS } from '@/packages/constants/blockchain'
import { prisma } from '@/lib/prisma'
import {
  getSessionFromRequest,
  getStoreAccess,
  rateLimit,
  STORE_PERMISSION,
  storeAccessHasPermission,
} from '@/lib/auth'
import {
  readAccessToken,
  signPublicResource,
  verifyPublicResource,
} from '@/lib/security/public-token'
import {
  sanitizePublicWebsiteUrl,
  sanitizeStoreCustomCssUrl,
  sanitizeStoreLogoUrl,
} from '@/lib/security/safe-url'
import {
  formatInvoiceCryptoAmount,
  formatInvoiceFiatAmount,
  normalizeTimestampMs,
} from '@/utils/invoice-format'
import { loadCheckoutEscrowSummary } from '@/lib/escrow/decision'
import { canOfferFunding } from '@/lib/invoice/usdc-funding'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    // Checkout pages poll status; keep limit high enough for ~15–20s refresh over invoice lifetime.
    if (!(await rateLimit(req, res, { scope: 'pub-find-invoice-by-id', limit: 300, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const id = Number(req.query.id)
    if (!id) {
      return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    }

    let invoice = await prisma.invoices.findFirst({
      where: {
        order_id: id,
        status: 1,
      },
    })

    if (!invoice) {
      return res.status(200).json({ message: 'Invalid invoice', result: false, data: null })
    }

    const tokenOk = verifyPublicResource('invoice', id, readAccessToken(req))
    const session = await getSessionFromRequest(req)
    const access =
      session && (await getStoreAccess(invoice.store_id, session.userId))
    const merchantOwns = Boolean(
      access &&
        (storeAccessHasPermission(access, STORE_PERMISSION.ViewStores) ||
          storeAccessHasPermission(access, STORE_PERMISSION.ModifyInvoices))
    )
    if (!tokenOk && !merchantOwns) {
      return res
        .status(403)
        .json({ message: 'Invalid or missing access token', result: false, data: null })
    }

    const token = FindTokenByChainIdsAndSymbol(
      WEB3.getChainIds(invoice.network === 1, invoice.chain_id),
      invoice.crypto as COINS
    )

    if (!token || invoice.crypto_amount == null) {
      return res.status(200).json({ message: 'Unsupported crypto', result: false, data: null })
    }

    const store = await prisma.stores.findFirst({
      where: {
        id: invoice.store_id,
        status: 1,
      },
    })

    if (!store) {
      return res.status(200).json({ message: 'Invalid store', result: false, data: null })
    }

    // Payable amount at on-chain token decimals (matches QR / settlement).
    const cryptoAmount =
      formatInvoiceCryptoAmount(invoice.crypto_amount, token.decimals) ||
      String(invoice.crypto_amount)

    const qrCodeText = WEB3.generateQRCodeText(
      invoice.network === 1,
      invoice.chain_id,
      invoice.destination_address,
      token.contractAddress,
      cryptoAmount
    )

    // Public checkout payload — no buyer PII; chain tx details only after settlement.
    const settled = String(invoice.order_status).toLowerCase().includes('settled') ||
      String(invoice.order_status).toLowerCase().includes('complete') ||
      invoice.paid === 1

    // Opt-in per store: escrow status and links to signed receipts for the buyer.
    const escrowSummary = settled ? await loadCheckoutEscrowSummary(invoice) : null

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        storeId: invoice.store_id,
        chainId: invoice.chain_id,
        network: invoice.network,
        orderId: invoice.order_id,
        currency: invoice.currency,
        amount: formatInvoiceFiatAmount(invoice.amount),
        crypto: invoice.crypto,
        cryptoAmount: cryptoAmount,
        cryptoDecimals: token.decimals,
        rate: invoice.rate,
        lightningInvoice: invoice.lightning_invoice,
        lightningUrl: invoice.lightning_url,
        description: invoice.description,
        orderStatus: invoice.order_status,
        paymentMethod: invoice.payment_method,
        destinationAddress: invoice.destination_address,
        paid: invoice.paid,
        ...(process.env.NEXT_PUBLIC_INVOICE_USDC_FUNDING === 'bitpont' && canOfferFunding(invoice)
          ? { fundingEligible: true }
          : {}),
        sourceType: invoice.source_type,
        status: invoice.status,
        createdAt: invoice.created_at,
        updatedAt: invoice.updated_at,
        expirationAt: invoice.expiration_at,
        hash: settled ? invoice.hash : undefined,
        fromAddress: settled ? invoice.from_address : undefined,
        toAddress: settled ? invoice.to_address : undefined,
        blockTimestamp: settled ? normalizeTimestampMs(invoice.block_timestamp) : undefined,
        qrLightningCodeText: invoice.lightning_invoice
          ? `lightning:${invoice.lightning_invoice?.toUpperCase()}`
          : undefined,
        qrCodeText: qrCodeText,
        storeName: store.name,
        storeBrandColor: store.brand_color,
        storeLogoUrl: sanitizeStoreLogoUrl(store.logo_url),
        storeWebsite: sanitizePublicWebsiteUrl(store.website),
        storeCustomCssUrl: sanitizeStoreCustomCssUrl(store.custom_css_url),
        ...(escrowSummary ? { escrowSummary } : {}),
        // Fresh share token for merchants only — buyers already have ?t=.
        // Escrow fields stay merchant-only (not for public checkout).
        ...(merchantOwns
          ? {
              accessToken: signPublicResource('invoice', invoice.order_id),
              depositMode: invoice.deposit_mode,
              depositSalt: invoice.deposit_salt,
              depositFactory: invoice.deposit_factory,
              depositDeployed: invoice.deposit_deployed,
              escrowStatus: invoice.escrow_status,
              releaseId: invoice.release_id,
              beneficiaryAddress: invoice.beneficiary_address,
              platformFeeBps: invoice.platform_fee_bps,
              platformCryptoAmount: invoice.platform_crypto_amount,
              beneficiaryCryptoAmount: invoice.beneficiary_crypto_amount,
              heldAt: invoice.held_at,
              releasedAt: invoice.released_at,
              refundedAt: invoice.refunded_at,
              refundedCryptoAmount: invoice.refunded_crypto_amount,
              platformPayoutId: invoice.platform_payout_id,
              beneficiaryPayoutId: invoice.beneficiary_payout_id,
              refundPayoutId: invoice.refund_payout_id,
              amlStatus: invoice.aml_status,
              amlReason: invoice.aml_reason,
            }
          : {}),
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
