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
import { prisma } from '@/lib/prisma'
import { queueDepositSweepJob } from '@/lib/escrow/sweep'

/**
 * Queue a CREATE2 deposit sweep/deploy job.
 * On-chain deploy+sweep signing lands in a later executor (EOA / multisig); this records the ops intent.
 */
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

    if (owned.via === 'session' && owned.actorUserId) {
      const access = await getStoreAccess(owned.storeId, owned.actorUserId)
      if (
        !access ||
        (!storeAccessHasPermission(access, STORE_PERMISSION.ModifyInvoices) &&
          !storeAccessHasPermission(access, STORE_PERMISSION.ManagePayouts))
      ) {
        return forbidden(res, 'Insufficient store permission')
      }
    }

    if (
      !(await rateLimit(req, res, {
        scope: `create_deposit_sweep_job:${storeId}`,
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

    const invoice = await prisma.invoices.findFirst({
      where: { store_id: storeId, order_id: orderId, status: 1 },
    })
    if (!invoice) {
      return res.status(200).json({ message: 'Invoice not found', result: false, data: null })
    }

    const queued = await queueDepositSweepJob({ storeId, invoice })
    if (!queued.ok) {
      return res.status(200).json({ message: queued.message, result: false, data: null })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: queued.job.id,
        jobStatus: queued.job.job_status,
        depositAddress: queued.job.deposit_address,
        depositSalt: queued.job.deposit_salt,
        depositFactory: invoice.deposit_factory,
        note:
          'Job queued. Broadcast via invoice Escrow panel (execute_deposit_sweep_job) or enable Auto-sweep when treasury is the store Tron hot wallet.',
        idempotent: queued.idempotent,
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
