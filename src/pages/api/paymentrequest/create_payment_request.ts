import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { EMAIL_RULE_TRIGGER, PAYMENT_REQUEST_STATUS } from '@/packages/constants'
import { deliverEmailRules } from '@/lib/email/deliver-rules'
import { BigIsPositive, GenerateOrderIDByTime } from '@/utils/number'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import { signPublicResource } from '@/lib/security/public-token'
import { formatInvoiceFiatAmount } from '@/utils/invoice-format'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.body.store_id,
      STORE_PERMISSION.ModifyPaymentRequests,
      req.body.user_id
    )
    if (!access) return

    if (!(await rateLimit(req, res, { scope: 'rl-create_payment_request', limit: 60, windowMs: 15 * 60 * 1000 }))) {
      return
    }
    const userId = access.userId
    const storeId = access.storeId

    const network = Number(req.body.network)
    if (!network) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    if (req.body.amount == null || req.body.amount === '' || !BigIsPositive(req.body.amount)) {
      return res.status(200).json({ message: 'Invalid amount', result: false, data: null })
    }
    const amount = Number(formatInvoiceFiatAmount(req.body.amount, 2))

    const paymentRequestId = GenerateOrderIDByTime()
    const title = req.body.title
    const currency = req.body.currency
    const showAllowCustomAmount = req.body.show_allow_custom_amount
    const expirationDate = req.body.expiration_date
    const email = req.body.email
    const requestCustomerData = req.body.request_customer_data
    const memo = req.body.memo

    const payment_request = await prisma.payment_requests.create({
      data: {
        user_id: userId,
        store_id: storeId,
        network: network,
        payment_request_id: paymentRequestId,
        title: title,
        amount: amount,
        currency: currency,
        show_allow_custom_amount: showAllowCustomAmount,
        email: email,
        request_customer_data: requestCustomerData,
        memo: memo,
        payment_request_status: PAYMENT_REQUEST_STATUS.Pending,
        expiration_at: new Date(expirationDate),
        status: 1,
      },
    })

    await deliverEmailRules({
      storeId,
      trigger: EMAIL_RULE_TRIGGER.PAYMENT_REQUEST_CREATED,
      vars: {
        PaymentRequestId: paymentRequestId,
        Title: title,
        Amount: amount,
        Currency: currency,
        Status: PAYMENT_REQUEST_STATUS.Pending,
        StoreId: storeId,
      },
      buyerEmail: email,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: payment_request.id,
        paymentRequestId: paymentRequestId,
        accessToken: signPublicResource('payment_request', paymentRequestId),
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
