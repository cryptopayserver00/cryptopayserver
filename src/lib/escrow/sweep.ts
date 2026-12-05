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

  const existing = await prisma.deposit_sweep_jobs.findFirst({
    where: {
      store_id: params.storeId,
      order_id: invoice.order_id,
      status: 1,
      job_status: { in: ['pending', 'deploy_required', 'sweeping'] },
    },
  })
  if (existing) {
    return {
      ok: true,
      idempotent: true,
      job: {
        id: existing.id,
        job_status: existing.job_status,
        deposit_address: existing.deposit_address,
        deposit_salt: existing.deposit_salt,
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
