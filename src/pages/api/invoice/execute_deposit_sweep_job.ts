import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  forbidden,
  getStoreAccess,
  rateLimit,
  requireAccountPassword,
  requireAuth,
  requireWalletPasswordIfSet,
  STORE_PERMISSION,
  storeAccessHasPermission,
} from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { loadStoreTronDeployWallet } from '@/lib/create2/store-tron-wallet'
import { executeDepositSweepJob } from '@/lib/escrow/sweep-executor'
import { queueDepositSweepJob } from '@/lib/escrow/sweep'

/**
 * Broadcast CREATE2 deployDeposit + sweepToken for a queued deposit_sweep_jobs row.
 * Requires session + account/wallet passwords (same trust model as CREATE2 factory deploy).
 * API keys are not accepted — hot-key unlock must stay interactive.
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
        scope: `execute_deposit_sweep_job:${storeId}`,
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

    if (
      !(await requireAccountPassword(
        req,
        res,
        auth.userId,
        req.body.account_password || req.body.password,
        'Account password required to broadcast CREATE2 sweep'
      ))
    ) {
      return
    }

    // Ensure a job exists when only order_id is provided.
    if (!jobId && orderId) {
      const invoice = await prisma.invoices.findFirst({
        where: { store_id: storeId, order_id: orderId, status: 1 },
      })
      if (!invoice) {
        return res.status(200).json({ message: 'Invoice not found', result: false, data: null })
      }
      const queued = await queueDepositSweepJob({ storeId, invoice })
      if (!queued.ok && !queued.skipped) {
        return res.status(200).json({ message: queued.message, result: false, data: null })
      }
    }

    const networkHint = Number(req.body.network)
    let network = networkHint === 1 || networkHint === 2 ? networkHint : 0
    if (!network) {
      const job = jobId
        ? await prisma.deposit_sweep_jobs.findFirst({
            where: { id: jobId, store_id: storeId, status: 1 },
            select: { network: true },
          })
        : await prisma.deposit_sweep_jobs.findFirst({
            where: { store_id: storeId, order_id: orderId, status: 1 },
            orderBy: { id: 'desc' },
            select: { network: true },
          })
      network = job?.network === 1 ? 1 : 2
    }

    const loaded = await loadStoreTronDeployWallet({
      userId: auth.userId,
      storeId,
      network,
    })
    if (!loaded.ok) {
      return res.status(200).json({ message: loaded.message, result: false, data: null })
    }

    const walletRow = await prisma.wallets.findFirst({
      where: { id: loaded.wallet.walletId, user_id: auth.userId, status: 1 },
      select: { id: true, password: true },
    })
    if (!walletRow) {
      return res.status(200).json({ message: 'Wallet not found', result: false, data: null })
    }
    if (!(await requireWalletPasswordIfSet(req, res, walletRow, req.body.wallet_password))) {
      return
    }

    const outcome = await executeDepositSweepJob({
      storeId,
      userId: auth.userId,
      jobId: jobId || undefined,
      orderId: orderId || undefined,
      privateKey: loaded.wallet.privateKey,
      signerAddress: loaded.wallet.address,
    })

    if (!outcome.ok) {
      return res.status(200).json({
        message: outcome.message,
        result: false,
        data: {
          jobId: outcome.jobId ?? null,
          retryable: outcome.retryable ?? false,
        },
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        jobId: outcome.jobId,
        jobStatus: outcome.jobStatus,
        deployTxId: outcome.deployTxId,
        sweepTxId: outcome.sweepTxId,
        alreadyDeployed: outcome.alreadyDeployed,
        skippedEmpty: outcome.skippedEmpty,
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
