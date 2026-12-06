import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  forbidden,
  getStoreAccess,
  rateLimit,
  requireAuth,
  STORE_PERMISSION,
  storeAccessHasPermission,
} from '@/lib/auth'
import { proposeMultisigDepositSweep } from '@/lib/escrow/multisig-sweep-tron'

/**
 * Propose Tron Account Permission multisig call for CREATE2 deployDeposit or sweepToken.
 * Session-only (same trust model as payout multisig propose).
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const auth = await requireAuth(req, res)
    if (!auth) return

    const storeId = Number(req.body.store_id)
    if (!storeId) {
      return res.status(200).json({ message: 'Invalid store_id', result: false, data: null })
    }

    const access = await getStoreAccess(storeId, auth.userId)
    if (
      !access ||
      (!storeAccessHasPermission(access, STORE_PERMISSION.ModifyInvoices) &&
        !storeAccessHasPermission(access, STORE_PERMISSION.ManagePayouts))
    ) {
      return forbidden(res, 'Insufficient store permission')
    }

    if (
      !(await rateLimit(req, res, {
        scope: `propose_multisig_deposit_sweep:${storeId}`,
        limit: 30,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const orderId = Number(req.body.order_id)
    const jobId = Number(req.body.job_id)
    if (!orderId && !jobId) {
      return res.status(200).json({
        message: 'Provide order_id and/or job_id',
        result: false,
        data: null,
      })
    }

    const stepRaw = String(req.body.step || '').trim().toLowerCase()
    const step =
      stepRaw === 'deploy' || stepRaw === 'sweep'
        ? (stepRaw as 'deploy' | 'sweep')
        : undefined

    const result = await proposeMultisigDepositSweep({
      storeId,
      userId: auth.userId,
      orderId: orderId || undefined,
      jobId: jobId || undefined,
      step,
    })

    if (!result.ok) {
      return res.status(200).json({ message: result.message, result: false, data: null })
    }

    if (result.completed) {
      return res.status(200).json({
        message: '',
        result: true,
        data: {
          completed: true,
          jobId: result.job.id,
          jobStatus: result.job.job_status,
          idempotent: true,
        },
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        completed: false,
        idempotent: result.idempotent,
        step: result.step,
        jobId: result.job.id,
        jobStatus: result.job.job_status,
        proposalId: result.proposal?.id,
        proposalStatus: result.proposal?.proposal_status,
        threshold: result.proposal?.threshold,
        permissionId: result.proposal?.permission_id,
        fromAddress: result.proposal?.from_address,
        contractAddress: result.proposal?.contract_address,
        functionSelector: result.proposal?.function_selector,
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
