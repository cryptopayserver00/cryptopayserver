import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireOwnedStore } from '@/lib/auth'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const id = Number(req.query.id)
    if (!id) {
      return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    }

    const owned = await requireOwnedStore(req, res, id, req.query.user_id)
    if (!owned) return

    if (!(await rateLimit(req, res, { scope: 'rl-find_store_by_id', limit: 120, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const store = await prisma.stores.findFirst({
      where: {
        id: owned.storeId,
        user_id: owned.userId,
        status: 1,
      },
    })

    if (!store) {
      return res.status(200).json({ message: 'Cannot find', result: false, data: null })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: store.id,
        name: store.name,
        slug: store.slug || '',
        website: store.website,
        currency: store.currency,
        brandColor: store.brand_color,
        logoUrl: store.logo_url,
        customCssUrl: store.custom_css_url,
        intro: store.intro || '',
        publicPage: store.public_page === 1,
        allowAnyoneCreateInvoice: store.allow_anyone_create_invoice,
        add_additionalFeeToInvoice: store.add_additional_fee_to_invoice,
        invoice_expiresIfNotPaidFullAmount: store.invoice_expires_if_not_paid_full_amount,
        invoicePaidLessThanPrecent: store.invoice_paid_less_than_precent,
        minimumExpiraionTimeForRefund: store.minimum_expiraion_time_for_refund,
        priceSource: store.price_source,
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
