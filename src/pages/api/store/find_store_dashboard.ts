import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { CURRENCY_SYMBOLS, ORDER_STATUS, PAYOUT_STATUS } from '@/packages/constants'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireOwnedStore } from '@/lib/auth'
import { formatInvoiceFiatAmount } from '@/utils/invoice-format'

function daysAgo(days: number): Date {
  const d = new Date()
  d.setHours(d.getHours() - 24 * days)
  return d
}

function sumAmounts(rows: { amount: number }[]): number {
  return rows.reduce((acc, row) => acc + (Number(row.amount) || 0), 0)
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const owned = await requireOwnedStore(req, res, req.query.id, req.query.user_id)
    if (!owned) return

    if (
      !(await rateLimit(req, res, {
        scope: 'rl-find_store_dashboard',
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const network = Number(req.query.network)
    if (!network) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    const store = await prisma.stores.findFirst({
      where: { id: owned.storeId, user_id: owned.userId, status: 1 },
      select: { currency: true, name: true, price_source: true },
    })
    if (!store) {
      return res.status(200).json({ message: 'Cannot find store', result: false, data: null })
    }

    const baseWhere = {
      store_id: owned.storeId,
      network,
      status: 1,
    }

    const since7 = daysAgo(7)
    const since30 = daysAgo(30)

    const [
      processingInvoices,
      settledInvoices,
      expiredInvoices,
      invalidInvoices,
      awaitingApprovalPayouts,
      awaitingPaymentPayouts,
      inProgressPayouts,
      completedPayouts,
      settled7d,
      settled30d,
      created7d,
      created30d,
    ] = await Promise.all([
      prisma.invoices.count({
        where: { ...baseWhere, order_status: ORDER_STATUS.Processing },
      }),
      prisma.invoices.count({
        where: { ...baseWhere, order_status: ORDER_STATUS.Settled },
      }),
      prisma.invoices.count({
        where: { ...baseWhere, order_status: ORDER_STATUS.Expired },
      }),
      prisma.invoices.count({
        where: { ...baseWhere, order_status: ORDER_STATUS.Invalid },
      }),
      prisma.payouts.count({
        where: { ...baseWhere, payout_status: PAYOUT_STATUS.AwaitingApproval },
      }),
      prisma.payouts.count({
        where: { ...baseWhere, payout_status: PAYOUT_STATUS.AwaitingPayment },
      }),
      prisma.payouts.count({
        where: { ...baseWhere, payout_status: PAYOUT_STATUS.InProgress },
      }),
      prisma.payouts.count({
        where: { ...baseWhere, payout_status: PAYOUT_STATUS.Completed },
      }),
      prisma.invoices.findMany({
        where: {
          ...baseWhere,
          order_status: ORDER_STATUS.Settled,
          created_at: { gte: since7 },
        },
        select: { amount: true },
      }),
      prisma.invoices.findMany({
        where: {
          ...baseWhere,
          order_status: ORDER_STATUS.Settled,
          created_at: { gte: since30 },
        },
        select: { amount: true },
      }),
      prisma.invoices.count({
        where: { ...baseWhere, created_at: { gte: since7 } },
      }),
      prisma.invoices.count({
        where: { ...baseWhere, created_at: { gte: since30 } },
      }),
    ])

    const currency = store.currency || 'USD'
    const settledAmount7d = sumAmounts(settled7d)
    const settledAmount30d = sumAmounts(settled30d)

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        storeName: store.name,
        currency,
        currencySymbol: CURRENCY_SYMBOLS[currency] ?? '',
        priceSource: store.price_source,
        invoices: {
          processing: processingInvoices,
          settled: settledInvoices,
          expired: expiredInvoices,
          invalid: invalidInvoices,
          total:
            processingInvoices + settledInvoices + expiredInvoices + invalidInvoices,
        },
        payouts: {
          awaitingApproval: awaitingApprovalPayouts,
          awaitingPayment: awaitingPaymentPayouts,
          inProgress: inProgressPayouts,
          completed: completedPayouts,
        },
        last7Days: {
          settledAmount: formatInvoiceFiatAmount(settledAmount7d),
          settledCount: settled7d.length,
          createdCount: created7d,
        },
        last30Days: {
          settledAmount: formatInvoiceFiatAmount(settledAmount30d),
          settledCount: settled30d.length,
          createdCount: created30d,
        },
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
