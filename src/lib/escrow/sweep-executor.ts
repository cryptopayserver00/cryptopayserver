import { prisma } from '@/lib/prisma'
import { CHAINS, COINS } from '@/packages/constants/blockchain'
import { WEB3 } from '@/packages/web3'
import { FindTokenByChainIdsAndSymbol } from '@/utils/web3'
import {
  callDeployDeposit,
  callSweepToken,
  isRetryableTronSweepError,
  sameTronAddress,
} from '@/lib/create2/sweep-tron'
import {
  getOrCreateEscrowSettings,
  isEscrowPayoutsPaused,
  withCreate2ForNetwork,
} from '@/lib/escrow/settings'
import { loadStoreTronDeployWallet } from '@/lib/create2/store-tron-wallet'
import { createStoreOwnerNotification } from '@/lib/notifications/notify'
import { NOTIFICATION_SETTING_ID, NOTIFICATION_TYPE } from '@/packages/constants'

export type SweepJobRow = {
  id: number
  store_id: number
  invoice_id: number
  order_id: bigint | number
  chain_id: number
  network: number
  deposit_address: string
  deposit_salt: string
  token_symbol: string
  job_status: string
  tx_hash: string | null
  last_error: string | null
}

export type ExecuteSweepResult =
  | {
      ok: true
      jobId: number
      jobStatus: string
      deployTxId: string | null
      sweepTxId: string | null
      alreadyDeployed: boolean
      skippedEmpty: boolean
    }
  | { ok: false; message: string; retryable?: boolean; jobId?: number }

async function claimJob(jobId: number): Promise<SweepJobRow | null> {
  // Include `sweeping` so interactive retries can reclaim a crashed worker lock.
  const claimed = await prisma.deposit_sweep_jobs.updateMany({
    where: {
      id: jobId,
      status: 1,
      job_status: { in: ['pending', 'deploy_required', 'failed', 'sweeping'] },
    },
    data: {
      job_status: 'sweeping',
      last_error: null,
    },
  })
  if (claimed.count === 0) return null

  const row = await prisma.deposit_sweep_jobs.findFirst({
    where: { id: jobId, status: 1 },
  })
  return row as SweepJobRow | null
}

async function markJob(
  jobId: number,
  data: {
    job_status: string
    tx_hash?: string | null
    last_error?: string | null
  }
) {
  await prisma.deposit_sweep_jobs.update({
    where: { id: jobId },
    data: {
      job_status: data.job_status,
      ...(data.tx_hash !== undefined ? { tx_hash: data.tx_hash } : {}),
      ...(data.last_error !== undefined ? { last_error: data.last_error } : {}),
    },
  })
}

/**
 * Execute one CREATE2 deposit_sweep_jobs row:
 * deployDeposit (if needed) → sweepToken → mark completed.
 *
 * Requires the store Tron payment wallet private key and that it matches
 * escrow create2_treasury_address (EOA treasury). Multisig treasury is not auto-executed here.
 */
export async function executeDepositSweepJob(params: {
  storeId: number
  userId: number
  jobId?: number
  orderId?: number
  privateKey: string
  signerAddress: string
}): Promise<ExecuteSweepResult> {
  const settings = await getOrCreateEscrowSettings(params.storeId, params.userId)
  if (isEscrowPayoutsPaused(settings)) {
    return { ok: false, message: 'Escrow payouts are paused — sweep blocked' }
  }

  let job: SweepJobRow | null = null
  if (params.jobId) {
    job = (await prisma.deposit_sweep_jobs.findFirst({
      where: { id: params.jobId, store_id: params.storeId, status: 1 },
    })) as SweepJobRow | null
  } else if (params.orderId) {
    job = (await prisma.deposit_sweep_jobs.findFirst({
      where: {
        store_id: params.storeId,
        order_id: params.orderId,
        status: 1,
        job_status: { in: ['pending', 'deploy_required', 'failed', 'sweeping'] },
      },
      orderBy: { id: 'desc' },
    })) as SweepJobRow | null
    if (!job) {
      job = (await prisma.deposit_sweep_jobs.findFirst({
        where: {
          store_id: params.storeId,
          order_id: params.orderId,
          status: 1,
          job_status: 'completed',
        },
        orderBy: { id: 'desc' },
      })) as SweepJobRow | null
    }
  }

  if (!job) {
    return { ok: false, message: 'Sweep job not found' }
  }

  if (job.chain_id !== CHAINS.TRON) {
    return { ok: false, message: 'Only Tron CREATE2 sweeps are supported', jobId: job.id }
  }

  const create2 = withCreate2ForNetwork(settings, job.network === 1 ? 1 : 2)
  const factory = String(create2.create2_factory_address || '').trim()
  const treasury = String(create2.create2_treasury_address || '').trim()
  if (!factory || !treasury) {
    return {
      ok: false,
      message: `CREATE2 factory/treasury not configured for network=${job.network === 1 ? 1 : 2}`,
      jobId: job.id,
    }
  }

  if (!sameTronAddress(treasury, params.signerAddress)) {
    return {
      ok: false,
      message:
        'Signer wallet is not the CREATE2 treasury. Set treasury to the store Tron payment address for EOA sweep, or run deployDeposit/sweepToken via multisig manually.',
      jobId: job.id,
    }
  }

  if (job.job_status === 'completed') {
    return {
      ok: true,
      jobId: job.id,
      jobStatus: 'completed',
      deployTxId: null,
      sweepTxId: job.tx_hash,
      alreadyDeployed: true,
      skippedEmpty: false,
    }
  }

  if (job.job_status === 'sweeping') {
    // Stale lock from a crashed worker — allow reclaim after claiming again below.
  }

  const claimed = await claimJob(job.id)
  if (!claimed) {
    // Another worker may have completed it.
    const again = await prisma.deposit_sweep_jobs.findFirst({
      where: { id: job.id, status: 1 },
    })
    if (again?.job_status === 'completed') {
      return {
        ok: true,
        jobId: job.id,
        jobStatus: 'completed',
        deployTxId: null,
        sweepTxId: again.tx_hash,
        alreadyDeployed: true,
        skippedEmpty: false,
      }
    }
    return {
      ok: false,
      message: 'Sweep job is already in progress',
      retryable: true,
      jobId: job.id,
    }
  }

  // claimJob already set sweeping; remember preferred rollback status from prior state.
  const prior = job.job_status
  const rollbackStatus =
    prior === 'pending' || prior === 'deploy_required'
      ? prior
      : 'deploy_required'

  try {
    const tokenMeta = FindTokenByChainIdsAndSymbol(
      WEB3.getChainIds(claimed.network === 1, claimed.chain_id),
      String(claimed.token_symbol || 'USDT').toUpperCase() as COINS
    )
    if (!tokenMeta || tokenMeta.isMainCoin || !tokenMeta.contractAddress) {
      throw new Error(`Token contract not found for ${claimed.token_symbol}`)
    }
    const tokenAddress = String(tokenMeta.contractAddress).trim()

    const deploy = await callDeployDeposit({
      network: claimed.network,
      privateKey: params.privateKey,
      factoryAddress: factory,
      salt: claimed.deposit_salt,
      depositAddress: claimed.deposit_address,
    })

    await prisma.invoices.updateMany({
      where: { id: claimed.invoice_id, store_id: params.storeId },
      data: { deposit_deployed: 1 },
    })

    const sweep = await callSweepToken({
      network: claimed.network,
      privateKey: params.privateKey,
      depositAddress: claimed.deposit_address,
      tokenAddress,
      amount: 0,
    })

    const txHash = sweep.txId || deploy.txId || claimed.tx_hash || null
    await markJob(claimed.id, {
      job_status: 'completed',
      tx_hash: txHash,
      last_error: sweep.skippedEmpty ? 'deployed; token balance was empty (nothing to sweep)' : null,
    })

    const completedMessage = sweep.skippedEmpty
      ? `CREATE2 sweep job #${claimed.id} completed (empty balance)${
          deploy.txId ? ` deploy=${deploy.txId}` : ''
        }`
      : `CREATE2 sweep job #${claimed.id} completed` +
        (deploy.txId ? ` deploy=${deploy.txId}` : '') +
        (sweep.txId ? ` sweep=${sweep.txId}` : '')

    await prisma.invoice_events.create({
      data: {
        invoice_id: claimed.invoice_id,
        order_id: claimed.order_id,
        message: completedMessage,
        status: 1,
      },
    })

    await createStoreOwnerNotification({
      storeId: claimed.store_id,
      userId: params.userId,
      network: claimed.network,
      settingId: NOTIFICATION_SETTING_ID.DEPOSIT_SWEEP,
      label: NOTIFICATION_TYPE.Sweep,
      message: sweep.skippedEmpty
        ? `CREATE2 sweep #${claimed.id} for invoice #${claimed.order_id} finished with empty balance.`
        : `CREATE2 sweep #${claimed.id} for invoice #${claimed.order_id} completed.`,
      url: `/payments/invoices/${claimed.order_id}`,
    })

    return {
      ok: true,
      jobId: claimed.id,
      jobStatus: 'completed',
      deployTxId: deploy.txId,
      sweepTxId: sweep.txId || null,
      alreadyDeployed: deploy.alreadyDeployed,
      skippedEmpty: sweep.skippedEmpty,
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Sweep execution failed'
    const retryable = isRetryableTronSweepError(message)
    await markJob(claimed.id, {
      job_status: retryable ? rollbackStatus : 'failed',
      last_error: message,
    })
    await prisma.invoice_events.create({
      data: {
        invoice_id: claimed.invoice_id,
        order_id: claimed.order_id,
        message: `CREATE2 sweep job #${claimed.id} failed: ${message}`,
        status: 1,
      },
    })
    if (!retryable) {
      await createStoreOwnerNotification({
        storeId: claimed.store_id,
        userId: params.userId,
        network: claimed.network,
        settingId: NOTIFICATION_SETTING_ID.DEPOSIT_SWEEP,
        label: NOTIFICATION_TYPE.Sweep,
        message: `CREATE2 sweep #${claimed.id} for invoice #${claimed.order_id} failed: ${message}`,
        url: `/payments/invoices/${claimed.order_id}`,
      })
    }
    return { ok: false, message, retryable, jobId: claimed.id }
  }
}

/**
 * Cron-friendly batch: stores with auto_sweep=1 and EOA treasury matching hot wallet.
 */
export async function runAutoDepositSweeps(params?: {
  limit?: number
}): Promise<{
  scanned: number
  attempted: number
  completed: number
  failed: number
  skipped: number
  results: Array<{ jobId: number; storeId: number; ok: boolean; message?: string }>
}> {
  const limit = Math.max(1, Math.min(params?.limit ?? 10, 25))
  const jobs = await prisma.deposit_sweep_jobs.findMany({
    where: {
      status: 1,
      chain_id: CHAINS.TRON,
      job_status: { in: ['pending', 'deploy_required', 'failed'] },
    },
    orderBy: { id: 'asc' },
    take: limit * 3,
  })

  const results: Array<{ jobId: number; storeId: number; ok: boolean; message?: string }> = []
  let attempted = 0
  let completed = 0
  let failed = 0
  let skipped = 0

  for (const job of jobs) {
    if (attempted >= limit) break

    const settings = await prisma.escrow_settings.findFirst({
      where: { store_id: job.store_id, status: 1 },
    })
    if (!settings || settings.auto_sweep !== 1) {
      skipped += 1
      continue
    }
    if (isEscrowPayoutsPaused(settings)) {
      skipped += 1
      continue
    }

    const create2 = withCreate2ForNetwork(settings as never, job.network === 1 ? 1 : 2)
    const treasury = String(create2.create2_treasury_address || '').trim()
    if (!treasury) {
      skipped += 1
      continue
    }

    const loaded = await loadStoreTronDeployWallet({
      userId: settings.user_id,
      storeId: job.store_id,
      network: job.network,
    })
    if (!loaded.ok) {
      skipped += 1
      results.push({ jobId: job.id, storeId: job.store_id, ok: false, message: loaded.message })
      continue
    }
    if (!sameTronAddress(treasury, loaded.wallet.address)) {
      skipped += 1
      results.push({
        jobId: job.id,
        storeId: job.store_id,
        ok: false,
        message: 'auto_sweep requires treasury == store Tron payment address',
      })
      continue
    }

    attempted += 1
    const outcome = await executeDepositSweepJob({
      storeId: job.store_id,
      userId: settings.user_id,
      jobId: job.id,
      privateKey: loaded.wallet.privateKey,
      signerAddress: loaded.wallet.address,
    })

    if (outcome.ok) {
      completed += 1
      results.push({ jobId: job.id, storeId: job.store_id, ok: true })
    } else {
      failed += 1
      results.push({
        jobId: job.id,
        storeId: job.store_id,
        ok: false,
        message: outcome.message,
      })
    }
  }

  return {
    scanned: jobs.length,
    attempted,
    completed,
    failed,
    skipped,
    results,
  }
}
