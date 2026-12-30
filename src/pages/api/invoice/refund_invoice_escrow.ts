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
import { refundInvoiceEscrow } from '@/lib/escrow/refund'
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
        scope: `refund_invoice_escrow:${storeId}`,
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

    const allowPostRelease =
      req.body.allow_post_release === true || req.body.allow_post_release === 1
    const createPayoutExplicit =
      req.body.create_payout === true ||
      req.body.create_payout === 1 ||
      req.body.create_payout === false ||
      req.body.create_payout === 2
    const actor = await resolveEscrowActor(owned, actorRole)
    const eventSuffix = decisionEventSuffix(actor, reason)
    const result = await refundInvoiceEscrow({
      eventSuffix,
      storeId,
      orderId,
      refundId: String(req.body.refund_id || ''),
      cryptoAmount: req.body.crypto_amount,
      amount: req.body.amount,
      refundAddress: req.body.refund_address,
      // Post-release defaults to creating an EscrowRefund payout unless explicitly disabled.
      createPayout: createPayoutExplicit
        ? req.body.create_payout === true || req.body.create_payout === 1
        : allowPostRelease
          ? true
          : false,
      allowPostRelease,
      cancelUnpaidSplitPayouts:
        req.body.cancel_unpaid_split_payouts !== false &&
        req.body.cancel_unpaid_split_payouts !== 2,
    })

    if (!result.ok) {
      return res.status(200).json({ message: result.message, result: false, data: null })
    }

    let decision = result.idempotent
      ? await findEscrowDecision(storeId, 'refund', result.refund?.refund_id)
      : null
    let extras: Record<string, unknown> = {}

    if (!result.idempotent && result.invoice && result.refund) {
      decision = await recordEscrowDecision({
        type: 'refund',
        invoice: result.invoice,
        refund: result.refund,
        full: result.full,
        actor,
        reason,
        req,
      })
      extras = {
        refund_id: result.refund.refund_id,
        refund_crypto_amount: result.refund.crypto_amount,
        refund_phase: result.phase,
        ...decisionWebhookFields(decision, actor, reason),
      }
    }

    if (!result.idempotent && result.invoice && result.phase !== 'post_release') {
      await deliverInvoiceEventWebhooks(
        result.invoice,
        INVOICE_WEBHOOK_EVENT.RefundCompleted,
        extras
      )
      if (result.full) {
        await deliverInvoiceEventWebhooks(
          result.invoice,
          INVOICE_WEBHOOK_EVENT.EscrowRefunded,
          extras
        )
      }
      await prisma.invoice_events.create({
        data: {
          invoice_id: result.invoice.id,
          order_id: result.invoice.order_id,
          message: result.full
            ? `Escrow fully refunded (${result.refund?.refund_id})${eventSuffix}`
            : `Escrow partial refund (${result.refund?.refund_id}: ${result.refund?.crypto_amount})${eventSuffix}`,
          status: 1,
        },
      })
      await createStoreOwnerNotification({
        storeId: result.invoice.store_id,
        userId: Number(result.invoice.user_id) || undefined,
        network: result.invoice.network,
        settingId: NOTIFICATION_SETTING_ID.ESCROW_UPDATES,
        label: NOTIFICATION_TYPE.Escrow,
        message: result.full
          ? `Escrow fully refunded on invoice #${result.invoice.order_id}.`
          : `Escrow partial refund on invoice #${result.invoice.order_id}.`,
        url: `/payments/invoices/${result.invoice.order_id}`,
      })
      await deliverEmailRules({
        storeId: result.invoice.store_id,
        trigger: EMAIL_RULE_TRIGGER.ESCROW_REFUNDED,
        vars: { ...invoiceEmailVars(result.invoice), ...decisionEmailVars(decision, reason) },
        buyerEmail: result.invoice.buyer_email || result.invoice.notification_email,
      })
    } else if (!result.idempotent && result.invoice && result.phase === 'post_release') {
      await deliverInvoiceEventWebhooks(
        result.invoice,
        INVOICE_WEBHOOK_EVENT.RefundCompleted,
        extras
      )
      await createStoreOwnerNotification({
        storeId: result.invoice.store_id,
        userId: Number(result.invoice.user_id) || undefined,
        network: result.invoice.network,
        settingId: NOTIFICATION_SETTING_ID.ESCROW_UPDATES,
        label: NOTIFICATION_TYPE.Escrow,
        message: `Post-release refund recorded on invoice #${result.invoice.order_id}.`,
        url: `/payments/invoices/${result.invoice.order_id}`,
      })
      await deliverEmailRules({
        storeId: result.invoice.store_id,
        trigger: EMAIL_RULE_TRIGGER.ESCROW_REFUNDED,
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
        refundId: result.refund?.refund_id,
        refundCryptoAmount: result.refund?.crypto_amount,
        refundedCryptoAmount: result.invoice?.refunded_crypto_amount,
        refundPayoutId: result.refund?.payout_id ?? result.invoice?.refund_payout_id,
        full: result.full,
        idempotent: result.idempotent,
        phase: result.phase,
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
