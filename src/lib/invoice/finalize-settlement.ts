import {
  EMAIL_RULE_TRIGGER,
  ESCROW_STATUS,
  INVOICE_SOURCE_TYPE,
  NOTIFICATION_SETTING_ID,
  NOTIFICATION_TYPE,
  ORDER_STATUS,
  PAYMENT_REQUEST_STATUS,
  PAYOUT_STATUS,
} from '@/packages/constants'
import { createStoreNotification } from '@/lib/notifications/notify'
import { deliverEmailRules, invoiceEmailVars } from '@/lib/email/deliver-rules'
import {
  buildInvoiceWebhookData,
  INVOICE_WEBHOOK_EVENT,
} from '@/lib/invoice/webhook-payload'
import { applyEscrowHoldAfterSettlement } from '@/lib/escrow/hold'
import { deliverInvoiceEventWebhooks } from '@/lib/escrow/notify'
import { settleShopifyOrderForInvoice } from '@/lib/shopify/settle'
import { settleCrowdfundForInvoice } from '@/lib/plugins/settle-crowdfund'
import { EMAIL } from '@/utils/email'
import { prisma } from '@/lib/prisma'
import { settleAiPlanPurchase } from '@/lib/ai/billing'

type SettledInvoice = NonNullable<Awaited<ReturnType<typeof prisma.invoices.findFirst>>>

export async function finalizeSettledInvoice(invoice: SettledInvoice): Promise<void> {
  const invoice_event_datas: Array<{
    invoice_id: number
    order_id: bigint | number
    message: string
    status: number
  }> = []

  switch (invoice.source_type) {
    case INVOICE_SOURCE_TYPE.Invoice: {
      const notifyBody = buildInvoiceWebhookData(invoice)
      await deliverInvoiceEventWebhooks(invoice, INVOICE_WEBHOOK_EVENT.Settled)
      await settleShopifyOrderForInvoice(invoice)
      await settleCrowdfundForInvoice(invoice)

      const heldInvoice = await applyEscrowHoldAfterSettlement(invoice.id)
      if (heldInvoice?.escrow_status === ESCROW_STATUS.Held) {
        await deliverInvoiceEventWebhooks(heldInvoice, INVOICE_WEBHOOK_EVENT.EscrowHeld)
        invoice_event_datas.push({
          invoice_id: invoice.id,
          order_id: invoice.order_id,
          message: `Escrow held (${heldInvoice.deposit_mode || 'fixed'}; fee ${heldInvoice.platform_fee_bps ?? 0} bps)`,
          status: 1,
        })
        const holdOwnerId = Number(invoice.user_id)
        if (holdOwnerId) {
          await createStoreNotification({
            userId: holdOwnerId,
            storeId: invoice.store_id,
            network: invoice.network,
            settingId: NOTIFICATION_SETTING_ID.ESCROW_UPDATES,
            label: NOTIFICATION_TYPE.Escrow,
            message: `Escrow held on invoice #${invoice.order_id}.`,
            url: `/payments/invoices/${invoice.order_id}`,
          })
        }
        await deliverEmailRules({
          storeId: invoice.store_id,
          trigger: EMAIL_RULE_TRIGGER.ESCROW_HELD,
          vars: invoiceEmailVars(heldInvoice),
          buyerEmail: heldInvoice.buyer_email || heldInvoice.notification_email,
        })
      }

      const settledVars = invoiceEmailVars(invoice)
      const settledBuyer = invoice.buyer_email || invoice.notification_email
      await deliverEmailRules({
        storeId: invoice.store_id,
        trigger: EMAIL_RULE_TRIGGER.INVOICE_SETTLED,
        vars: settledVars,
        buyerEmail: settledBuyer,
      })
      await deliverEmailRules({
        storeId: invoice.store_id,
        trigger: EMAIL_RULE_TRIGGER.INVOICE_PAYMENT_SETTLED,
        vars: settledVars,
        buyerEmail: settledBuyer,
      })
      await deliverEmailRules({
        storeId: invoice.store_id,
        trigger: EMAIL_RULE_TRIGGER.INVOICE_RECEIVED_PAYMENT,
        vars: settledVars,
        buyerEmail: settledBuyer,
      })

      if (invoice.notification_email && invoice.notification_email !== '') {
        await EMAIL.sendInvoiceEmail(invoice.notification_email, notifyBody, {
          storeId: invoice.store_id,
          subject: `Invoice #${invoice.order_id} settled`,
        })
      }
      break
    }
    case INVOICE_SOURCE_TYPE.PaymentRequest: {
      const find_payment_request = await prisma.payment_requests.findFirst({
        where: {
          payment_request_id: invoice.external_payment_id,
          payment_request_status: PAYMENT_REQUEST_STATUS.Pending,
          status: 1,
        },
        select: { amount: true },
      })
      if (!find_payment_request) break

      const find_payment_request_invoice = await prisma.invoices.findMany({
        where: {
          source_type: INVOICE_SOURCE_TYPE.PaymentRequest,
          external_payment_id: invoice.external_payment_id,
          order_status: ORDER_STATUS.Settled,
          status: 1,
        },
        select: { amount: true },
      })
      const settledAmount = find_payment_request_invoice.reduce(
        (sum, row) => sum + row.amount,
        0
      )
      if (settledAmount >= find_payment_request.amount) {
        await prisma.payment_requests.updateMany({
          data: { payment_request_status: PAYMENT_REQUEST_STATUS.Settled },
          where: {
            payment_request_id: invoice.external_payment_id,
            payment_request_status: PAYMENT_REQUEST_STATUS.Pending,
            status: 1,
          },
        })
      }
      break
    }
    case INVOICE_SOURCE_TYPE.Payout: {
      const payoutRow = await prisma.payouts.findFirst({
        where: {
          payout_id: invoice.external_payment_id,
          payout_status: PAYOUT_STATUS.InProgress,
          status: 1,
        },
      })
      if (!payoutRow?.tx) break
      const { verifyPayoutOnChain } = await import('@/lib/payout/verify-on-chain')
      const verified = await verifyPayoutOnChain({
        chainId: payoutRow.chain_id,
        network: payoutRow.network,
        txHash: String(payoutRow.tx),
        destination: payoutRow.address,
        crypto: payoutRow.crypto,
        expectedAmount: payoutRow.crypto_amount != null ? payoutRow.crypto_amount : null,
      })
      if (!verified.ok) break
      await prisma.payouts.updateMany({
        data: { payout_status: PAYOUT_STATUS.Completed },
        where: {
          payout_id: invoice.external_payment_id,
          payout_status: PAYOUT_STATUS.InProgress,
          status: 1,
        },
      })
      break
    }
    default:
      break
  }

  try {
    await settleAiPlanPurchase({
      id: invoice.id,
      store_id: invoice.store_id,
      order_id: invoice.order_id,
      metadata: invoice.metadata,
    })
  } catch (error) {
    console.error('AI plan settlement failed', error)
  }

  invoice_event_datas.push({
    invoice_id: invoice.id,
    order_id: invoice.order_id,
    message: `Invoice status is Settled`,
    status: 1,
  })
  await prisma.invoice_events.createMany({ data: invoice_event_datas })

  const ownerId = Number(invoice.user_id)
  if (ownerId) {
    const paidLate =
      invoice.expiration_at instanceof Date && invoice.expiration_at.getTime() < Date.now()
    if (paidLate) {
      await createStoreNotification({
        userId: ownerId,
        storeId: invoice.store_id,
        network: invoice.network,
        settingId: NOTIFICATION_SETTING_ID.INVOICE_LATE_PAYMENT,
        label: NOTIFICATION_TYPE.Invoice,
        message: `Invoice #${invoice.order_id} was paid after expiration and is now settled.`,
        url: `/payments/invoices/${invoice.order_id}`,
      })
    }
    await createStoreNotification({
      userId: ownerId,
      storeId: invoice.store_id,
      network: invoice.network,
      settingId: NOTIFICATION_SETTING_ID.INVOICE_SETTLED,
      label: NOTIFICATION_TYPE.Invoice,
      message: `Invoice #${invoice.order_id} is settled.`,
      url: `/payments/invoices/${invoice.order_id}`,
    })
  }
}
