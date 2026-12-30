import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  apiKeyHasPermission,
  forbidden,
  getStoreAccess,
  rateLimit,
  requireAuthOrApiKey,
  STORE_PERMISSION,
  storeAccessHasPermission,
} from '@/lib/auth'
import { releaseInvoiceEscrow } from '@/lib/escrow/release'
import { deliverInvoiceEventWebhooks } from '@/lib/escrow/notify'
import {
  decisionEmailVars,
  decisionEventSuffix,
  decisionResponseFields,
  decisionWebhookFields,
  findEscrowDecision,
  recordEscrowDecision,
  resolveEscrowActor,
  validateEscrowReason,
} from '@/lib/escrow/decision'
import { INVOICE_WEBHOOK_EVENT } from '@/lib/invoice/webhook-payload'
import { createStoreOwnerNotification } from '@/lib/notifications/notify'
import {
  deliverEmailRules,
  invoiceEmailVars,
} from '@/lib/email/deliver-rules'
import {
  EMAIL_RULE_TRIGGER,
  NOTIFICATION_SETTING_ID,
  NOTIFICATION_TYPE,
} from '@/packages/constants'
import { prisma } from '@/lib/prisma'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const owned = await requireAuthOrApiKey(req, res, req.body.store_id, req.body.user_id)
    if (!owned) return
    const { storeId } = owned

    // APIKEYPERMISSIONS id 3 = Modify invoices
    if (owned.via === 'api_key' && !apiKeyHasPermission(owned.permissions, 3)) {
      return res.status(403).json({
        message: 'API key lacks modify-invoice permission',
        result: false,
        data: null,
      })
    }

    let actorRole: string | null = null
    if (owned.via === 'session' && owned.actorUserId) {
      const access = await getStoreAccess(owned.storeId, owned.actorUserId)
      if (!access || !storeAccessHasPermission(access, STORE_PERMISSION.ModifyInvoices)) {
        return forbidden(res, 'Insufficient store permission')
      }
      actorRole = access.role
    }

    if (
      !(await rateLimit(req, res, {
        scope: `release_invoice_escrow:${storeId}`,
        limit: 60,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const orderId = Number(req.body.order_id)
    if (!orderId) {
      return res.status(200).json({ message: 'Invalid order_id', result: false, data: null })
    }

    const reasonCheck = await validateEscrowReason(owned, req.body.reason)
    if (!reasonCheck.ok) {
      return res.status(200).json({ message: reasonCheck.message, result: false, data: null })
    }
    const { reason } = reasonCheck

    const result = await releaseInvoiceEscrow({
      storeId,
      orderId,
      releaseId: String(req.body.release_id || ''),
      beneficiaryAddress: req.body.beneficiary_address,
      platformAddress: req.body.platform_address,
      createPayouts: req.body.create_payouts !== false && req.body.create_payouts !== 2,
      platformFeeBps:
        req.body.platform_fee_bps !== undefined && req.body.platform_fee_bps !== null
          ? Number(req.body.platform_fee_bps)
          : null,
      queueSweep: req.body.queue_sweep !== false && req.body.queue_sweep !== 2,
    })

    if (!result.ok) {
      return res.status(200).json({ message: result.message, result: false, data: null })
    }

    let decision = result.idempotent
      ? await findEscrowDecision(storeId, 'release', result.invoice?.release_id)
      : null

    if (!result.idempotent && result.invoice) {
      const actor = await resolveEscrowActor(owned, actorRole)
      decision = await recordEscrowDecision({
        type: 'release',
        invoice: result.invoice,
        actor,
        reason,
        req,
        platformAddress: req.body.platform_address,
      })
      const extras = decisionWebhookFields(decision, actor, reason)
      await deliverInvoiceEventWebhooks(result.invoice, INVOICE_WEBHOOK_EVENT.EscrowReleased, extras)
      await deliverInvoiceEventWebhooks(result.invoice, INVOICE_WEBHOOK_EVENT.SplitCompleted, extras)

      await prisma.invoice_events.create({
        data: {
          invoice_id: result.invoice.id,
          order_id: result.invoice.order_id,
          message: `Escrow released (${result.invoice.release_id})${decisionEventSuffix(actor, reason)}`,
          status: 1,
        },
      })

      await createStoreOwnerNotification({
        storeId: result.invoice.store_id,
        userId: Number(result.invoice.user_id) || undefined,
        network: result.invoice.network,
        settingId: NOTIFICATION_SETTING_ID.ESCROW_UPDATES,
        label: NOTIFICATION_TYPE.Escrow,
        message: `Escrow released on invoice #${result.invoice.order_id}.`,
        url: `/payments/invoices/${result.invoice.order_id}`,
      })
      await deliverEmailRules({
        storeId: result.invoice.store_id,
        trigger: EMAIL_RULE_TRIGGER.ESCROW_RELEASED,
        vars: { ...invoiceEmailVars(result.invoice), ...decisionEmailVars(decision, reason) },
        buyerEmail: result.invoice.buyer_email || result.invoice.notification_email,
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        orderId: result.invoice?.order_id,
        escrowStatus: result.invoice?.escrow_status,
        releaseId: result.invoice?.release_id,
        platformFeeBps: result.invoice?.platform_fee_bps,
        platformCryptoAmount: result.invoice?.platform_crypto_amount,
        beneficiaryCryptoAmount: result.invoice?.beneficiary_crypto_amount,
        platformPayoutId: result.invoice?.platform_payout_id,
        beneficiaryPayoutId: result.invoice?.beneficiary_payout_id,
        beneficiaryAddress: result.invoice?.beneficiary_address,
        idempotent: result.idempotent,
        ...decisionResponseFields(decision),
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
