import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '../..'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { approveHeldInvoicePayment, rejectHeldInvoicePayment } from '@/lib/invoice/aml-hold'
import { finalizeSettledInvoice } from '@/lib/invoice/finalize-settlement'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return
    if (!(await rateLimit(req, res, { scope: 'rl-admin-risk-decide', limit: 60, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const invoiceId = Number(req.body?.invoice_id || 0)
    const decision = String(req.body?.decision || '').trim()
    if (!invoiceId || (decision !== 'allow' && decision !== 'reject')) {
      return res.status(200).json({ message: 'invoice_id and decision=allow|reject required', result: false, data: null })
    }

    if (decision === 'reject') {
      const rejected = await rejectHeldInvoicePayment(invoiceId)
      if (!rejected.ok) {
        return res.status(200).json({ message: rejected.message, result: false, data: null })
      }
      return res.status(200).json({ message: '', result: true, data: { decision } })
    }

    const approved = await approveHeldInvoicePayment(invoiceId)
    if (!approved.ok) {
      return res.status(200).json({ message: approved.message, result: false, data: null })
    }
    const invoice = await prisma.invoices.findFirst({ where: { id: invoiceId, status: 1 } })
    if (invoice) {
      await finalizeSettledInvoice(invoice)
    }
    return res.status(200).json({ message: '', result: true, data: { decision } })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
