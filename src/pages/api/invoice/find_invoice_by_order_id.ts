import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import {
  apiKeyHasPermission,
  forbidden,
  getStoreAccess,
  rateLimit,
  requireAuthOrApiKey,
  STORE_PERMISSION,
  storeAccessHasPermission,
} from '@/lib/auth'
import {
  formatInvoiceCryptoAmount,
  formatInvoiceFiatAmount,
  normalizeTimestampMs,
  resolveInvoiceTokenDecimals,
} from '@/utils/invoice-format'
import { signPublicResource } from '@/lib/security/public-token'

/**
 * Merchant invoice lookup by order_id.
 * Supports store API key (View invoices) or session with Modify invoices.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const owned = await requireAuthOrApiKey(req, res, req.query.store_id, req.query.user_id)
    if (!owned) return
    const { storeId } = owned

    // APIKEYPERMISSIONS id 1 = View invoices (also accept create/modify for backend polling keys)
    if (
      owned.via === 'api_key' &&
      !apiKeyHasPermission(owned.permissions, 1) &&
      !apiKeyHasPermission(owned.permissions, 2) &&
      !apiKeyHasPermission(owned.permissions, 3)
    ) {
      return res.status(403).json({
        message: 'API key lacks view-invoice permission',
        result: false,
        data: null,
      })
    }

    if (owned.via === 'session' && owned.actorUserId) {
      const access = await getStoreAccess(owned.storeId, owned.actorUserId)
      if (!access || !storeAccessHasPermission(access, STORE_PERMISSION.ModifyInvoices)) {
        return forbidden(res, 'Insufficient store permission')
      }
    }

    if (
      !(await rateLimit(req, res, {
        scope: `find_invoice_by_order_id:${storeId}`,
        limit: 180,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const orderId = Number(req.query.order_id)
    if (!orderId) {
      return res.status(200).json({ message: 'Invalid order_id', result: false, data: null })
    }

    const invoice = await prisma.invoices.findFirst({
      where: {
        order_id: orderId,
        store_id: storeId,
        status: 1,
      },
    })

    if (!invoice) {
      return res.status(200).json({ message: 'Invoice not found', result: false, data: null })
    }

    const decimals = resolveInvoiceTokenDecimals(
      invoice.crypto,
      invoice.chain_id,
      invoice.network
    )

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
        cryptoAmount: formatInvoiceCryptoAmount(invoice.crypto_amount, decimals),
        cryptoDecimals: decimals,
        rate: invoice.rate,
        description: invoice.description,
        buyerEmail: invoice.buyer_email,
        orderStatus: invoice.order_status,
        paymentMethod: invoice.payment_method,
        destinationAddress: invoice.destination_address,
        destinationTag: invoice.destination_tag,
        paid: invoice.paid,
        metadata: invoice.metadata,
        notificationUrl: invoice.notification_url,
        sourceType: invoice.source_type,
        createdAt: invoice.created_at,
        updatedAt: invoice.updated_at,
        expirationAt: invoice.expiration_at,
        hash: invoice.hash,
        fromAddress: invoice.from_address,
        toAddress: invoice.to_address,
        amlStatus: invoice.aml_status,
        amlReason: invoice.aml_reason,
        blockTimestamp: normalizeTimestampMs(invoice.block_timestamp),
        lightningInvoice: invoice.lightning_invoice,
        lightningUrl: invoice.lightning_url,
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
        accessToken: signPublicResource('invoice', invoice.order_id),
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
