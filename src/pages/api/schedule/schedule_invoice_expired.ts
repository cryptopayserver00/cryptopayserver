import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { NOTIFICATION_SETTING_ID, NOTIFICATION_TYPE, ORDER_STATUS } from '@/packages/constants'
import { createStoreNotification } from '@/lib/notifications/notify'
import { prisma } from '@/lib/prisma'
import { requireCronSecret, withCronLock } from '@/lib/auth'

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
        },
      })

      for (const invoice of invoices) {
        await prisma.invoices.update({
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
