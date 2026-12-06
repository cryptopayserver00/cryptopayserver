import { prisma } from '@/lib/prisma'
import { DEPOSIT_MODE } from '@/packages/constants'

export type QueueSweepResult =
  | {
      ok: true
      job: {
        id: number
        job_status: string
        deposit_address: string
        deposit_salt: string
      }
      idempotent: boolean
    }
  | { ok: false; message: string; skipped?: boolean }

/** Queue CREATE2 deploy/sweep ops intent for an invoice (no on-chain broadcast). */
export async function queueDepositSweepJob(params: {
  storeId: number
  invoice: {
    id: number
    order_id: number | bigint
    chain_id: number
    network: number
    destination_address: string
    deposit_mode: string | null
    deposit_salt: string | null
    deposit_deployed: number | null
    crypto: string
  }
}): Promise<QueueSweepResult> {
  const invoice = params.invoice
  if (invoice.deposit_mode !== DEPOSIT_MODE.Create2) {
    return { ok: false, message: 'Invoice is not a CREATE2 deposit', skipped: true }
  }
  if (!invoice.deposit_salt) {
    return { ok: false, message: 'Invoice is missing deposit_salt', skipped: true }
  }

  const existingOpen = await prisma.deposit_sweep_jobs.findFirst({
    where: {
      store_id: params.storeId,
      order_id: invoice.order_id,
      status: 1,
      job_status: { in: ['pending', 'deploy_required', 'sweeping', 'failed'] },
    },
    orderBy: { id: 'desc' },
  })
  if (existingOpen) {
    return {
      ok: true,
      idempotent: true,
      job: {
        id: existingOpen.id,
        job_status: existingOpen.job_status,
        deposit_address: existingOpen.deposit_address,
        deposit_salt: existingOpen.deposit_salt,
      },
    }
  }

  // Already swept once — reuse the completed row so re-clicks are idempotent.
  // A fresh job is only created when ops explicitly need another sweep (e.g. late top-up);
  // execute_deposit_sweep_job will short-circuit completed jobs before broadcasting.
  const existingCompleted = await prisma.deposit_sweep_jobs.findFirst({
    where: {
      store_id: params.storeId,
      order_id: invoice.order_id,
      status: 1,
      job_status: 'completed',
    },
    orderBy: { id: 'desc' },
  })
  if (existingCompleted) {
    return {
      ok: true,
      idempotent: true,
      job: {
        id: existingCompleted.id,
        job_status: existingCompleted.job_status,
        deposit_address: existingCompleted.deposit_address,
        deposit_salt: existingCompleted.deposit_salt,
      },
    }
  }

  const jobStatus = invoice.deposit_deployed === 1 ? 'pending' : 'deploy_required'
  const job = await prisma.deposit_sweep_jobs.create({
    data: {
      store_id: params.storeId,
      invoice_id: invoice.id,
      order_id: invoice.order_id,
      chain_id: invoice.chain_id,
      network: invoice.network,
      deposit_address: invoice.destination_address,
      deposit_salt: invoice.deposit_salt,
      token_symbol: invoice.crypto,
      job_status: jobStatus,
      status: 1,
    },
  })

  await prisma.invoice_events.create({
    data: {
      invoice_id: invoice.id,
      order_id: invoice.order_id,
      message: `CREATE2 sweep job #${job.id} queued (${jobStatus})`,
      status: 1,
    },
  })

  return {
    ok: true,
    idempotent: false,
    job: {
      id: job.id,
      job_status: job.job_status,
      deposit_address: job.deposit_address,
      deposit_salt: job.deposit_salt,
    },
  }
}
