import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  EMAIL_RULE_TRIGGER,
  NOTIFICATION_SETTING_ID,
  NOTIFICATION_TYPE,
  ORDER_STATUS,
} from '@/packages/constants'
import { createStoreNotification } from '@/lib/notifications/notify'
import {
  deliverEmailRules,
  invoiceEmailVars,
} from '@/lib/email/deliver-rules'
import { prisma } from '@/lib/prisma'
import { requireCronSecret, withCronLock } from '@/lib/auth'
import {
  buildInvoiceWebhookData,
  INVOICE_WEBHOOK_EVENT,
} from '@/lib/invoice/webhook-payload'
import { WEBHOOK } from '@/utils/webhook'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!requireCronSecret(req, res)) return

    const locked = await withCronLock('schedule_invoice_expired', 55_000, async () => {
      console.info('Schedule Invoice Expired')

      const now = new Date()
      const invoices = await prisma.invoices.findMany({
        where: {
          order_status: ORDER_STATUS.Processing,
          status: 1,
          expiration_at: { lte: now },
          aml_status: { in: ['none', 'clear'] },
        },
      })

      for (const invoice of invoices) {
        const updated = await prisma.invoices.update({
          data: {
            order_status: ORDER_STATUS.Expired,
          },
          where: {
            id: invoice.id,
            status: 1,
          },
        })

        await prisma.invoice_events.createMany({
          data: [
            {
              invoice_id: invoice.id,
              order_id: invoice.order_id,
              message: `Invoice status is Expired`,
              status: 1,
            },
            {
              invoice_id: invoice.id,
              order_id: invoice.order_id,
              message: `Invoice ${invoice.order_id} new event: invoice_expired`,
              status: 1,
            },
            {
              invoice_id: invoice.id,
              order_id: invoice.order_id,
              message: `Invoice ${invoice.order_id} is not monitored anymore.`,
              status: 1,
            },
          ],
        })

        const ownerId = Number(invoice.user_id)
        if (ownerId) {
          const partial = Number(invoice.paid) === 1
          await createStoreNotification({
            userId: ownerId,
            storeId: invoice.store_id,
            network: invoice.network,
            settingId: NOTIFICATION_SETTING_ID.INVOICE_EXPIRED,
            label: NOTIFICATION_TYPE.Invoice,
            message: partial
              ? `Invoice #${invoice.order_id} expired with a partial payment on record.`
              : `Invoice #${invoice.order_id} expired without payment.`,
            url: `/payments/invoices/${invoice.order_id}`,
          })
        }

        await deliverEmailRules({
          storeId: invoice.store_id,
          trigger: EMAIL_RULE_TRIGGER.INVOICE_EXPIRED,
          vars: invoiceEmailVars({
            ...updated,
            order_status: ORDER_STATUS.Expired,
          }),
          buyerEmail: invoice.buyer_email || invoice.notification_email,
        })

        const notifyBody = buildInvoiceWebhookData({
          ...updated,
          order_status: ORDER_STATUS.Expired,
        })

        if (invoice.notification_url && invoice.notification_url !== '') {
          try {
            await WEBHOOK.sendWebhook(invoice.notification_url, notifyBody, {
              event: INVOICE_WEBHOOK_EVENT.Expired,
              storeId: invoice.store_id,
              persist: true,
            })
          } catch (e) {
            console.error('invoice notification_url expired webhook failed', e)
          }
        }

        try {
          const storeHooks = await prisma.webhook_settings.findMany({
            where: {
              store_id: invoice.store_id,
              status: 1,
              enabled: 1,
            },
          })
          await WEBHOOK.deliverStoreWebhooks(
            invoice.store_id,
            notifyBody,
            INVOICE_WEBHOOK_EVENT.Expired,
            storeHooks
          )
        } catch (e) {
          console.error('store expired webhook delivery failed', e)
        }
      }

      return { expired: invoices.length }
    })

    if (!locked.acquired) {
      return res.status(200).json({ message: 'skipped: lock held', result: true, data: null })
    }

    return res.status(200).json({ message: '', result: true, data: locked.result })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
