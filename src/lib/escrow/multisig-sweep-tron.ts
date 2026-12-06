import { prisma } from '@/lib/prisma'
import { TRON } from '@/packages/web3/chain/tron'
import { FindTokenByChainIdsAndSymbol } from '@/utils/web3'
import { WEB3 } from '@/packages/web3'
import { CHAINS, COINS } from '@/packages/constants/blockchain'
import { PAYOUT_PROPOSAL_STATUS } from '@/packages/constants'
import { getPayoutSettingForChain } from '@/lib/payout/settings'
import {
  getOrCreateEscrowSettings,
  isEscrowPayoutsPaused,
  withCreate2ForNetwork,
} from '@/lib/escrow/settings'
import { queueDepositSweepJob } from '@/lib/escrow/sweep'
import {
  contractHasBytecode,
  sameTronAddress,
} from '@/lib/create2/sweep-tron'
import type { Types } from 'tronweb'
import { ethFormToTronBase58, toEthFormAddress } from '@/lib/create2/address'
import { TronWeb } from 'tronweb'

export type SweepProposalSignature = {
  address: string
  signature: string
  signedAt: string
}

export const SWEEP_PROPOSAL_STEP = {
  Deploy: 'deploy',
  Sweep: 'sweep',
} as const

function parseSignatures(raw: string): SweepProposalSignature[] {
  try {
    const parsed = JSON.parse(raw || '[]')
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((row) => ({
        address: String(row?.address || '').trim(),
        signature: String(row?.signature || '').trim(),
        signedAt: String(row?.signedAt || ''),
      }))
      .filter((row) => row.address && row.signature)
  } catch {
    return []
  }
}

function toTronBase58(address: string): string {
  const trimmed = String(address || '').trim()
  if (TronWeb.isAddress(trimmed) && trimmed.startsWith('T')) return trimmed
  return ethFormToTronBase58(toEthFormAddress(trimmed))
}

function normalizeSaltBytes32(salt: string): string {
  const raw = String(salt || '').trim()
  if (!raw) throw new Error('missing deposit salt')
  const hex = raw.startsWith('0x') ? raw.slice(2) : raw
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(`invalid deposit salt (want 32 bytes): ${raw}`)
  }
  return `0x${hex.toLowerCase()}`
}

async function resolveNextStep(params: {
  network: number
  depositAddress: string
  depositDeployed: number | null
}): Promise<'deploy' | 'sweep'> {
  if (params.depositDeployed === 1) return SWEEP_PROPOSAL_STEP.Sweep
  const tronWeb = await TRON.getTronClient(params.network === 1)
  const hasCode = await contractHasBytecode(tronWeb, params.depositAddress)
  return hasCode ? SWEEP_PROPOSAL_STEP.Sweep : SWEEP_PROPOSAL_STEP.Deploy
}

/**
 * Propose the next CREATE2 multisig step (deployDeposit or sweepToken) for an invoice job.
 * Uses Tron Account Permission on create2_treasury_address (permission id / threshold from payout settings).
 */
export async function proposeMultisigDepositSweep(params: {
  storeId: number
  userId: number
  orderId?: number
  jobId?: number
  /** Force a step; default picks deploy then sweep. */
  step?: 'deploy' | 'sweep'
}) {
  const settings = await getOrCreateEscrowSettings(params.storeId, params.userId)
  if (isEscrowPayoutsPaused(settings)) {
    return { ok: false as const, message: 'Escrow payouts are paused — sweep proposal blocked' }
  }

  let job =
    params.jobId != null
      ? await prisma.deposit_sweep_jobs.findFirst({
          where: { id: params.jobId, store_id: params.storeId, status: 1 },
        })
      : null

  const invoice = await prisma.invoices.findFirst({
    where: {
      store_id: params.storeId,
      ...(params.orderId
        ? { order_id: params.orderId }
        : job
          ? { id: job.invoice_id }
          : { id: -1 }),
      status: 1,
    },
  })
  if (!invoice) {
    return { ok: false as const, message: 'Invoice not found' }
  }

  if (!job) {
    const queued = await queueDepositSweepJob({ storeId: params.storeId, invoice })
    if (!queued.ok) {
      return { ok: false as const, message: queued.message }
    }
    job = await prisma.deposit_sweep_jobs.findFirst({
      where: { id: queued.job.id, store_id: params.storeId, status: 1 },
    })
  }
  if (!job) {
    return { ok: false as const, message: 'Sweep job not found' }
  }
  if (job.chain_id !== CHAINS.TRON) {
    return { ok: false as const, message: 'Only Tron CREATE2 multisig sweeps are supported' }
  }

  const create2 = withCreate2ForNetwork(settings, job.network === 1 ? 1 : 2)
  const factory = String(create2.create2_factory_address || '').trim()
  const treasury = String(create2.create2_treasury_address || '').trim()
  if (!factory || !treasury) {
    return {
      ok: false as const,
      message: `CREATE2 factory/treasury not configured for network=${job.network === 1 ? 1 : 2}`,
    }
  }
  if (job.job_status === 'completed') {
    return {
      ok: true as const,
      idempotent: true,
      completed: true as const,
      job,
      proposal: null,
      step: null,
    }
  }

  const step =
    params.step ||
    (await resolveNextStep({
      network: job.network,
      depositAddress: job.deposit_address,
      depositDeployed: invoice.deposit_deployed,
    }))

  const existing = await prisma.deposit_sweep_proposals.findFirst({
    where: {
      store_id: params.storeId,
      sweep_job_id: job.id,
      step,
      status: 1,
      proposal_status: {
        in: [PAYOUT_PROPOSAL_STATUS.PendingSignatures, PAYOUT_PROPOSAL_STATUS.Ready],
      },
    },
    orderBy: { id: 'desc' },
  })
  if (existing) {
    return {
      ok: true as const,
      idempotent: true,
      completed: false as const,
      job,
      proposal: existing,
      step,
    }
  }

  const payoutSetting = await getPayoutSettingForChain({
    storeId: params.storeId,
    userId: params.userId,
    chainId: job.chain_id,
    network: job.network,
  })
  const permissionId = Number(payoutSetting?.multisig_permission_id || 2)
  const threshold = Math.max(1, Number(payoutSetting?.multisig_threshold || 2))

  const from = toTronBase58(treasury)
  let functionSelector = ''
  let contractAddress = ''
  let parameter: Array<{ type: string; value: string | number }> = []

  if (step === SWEEP_PROPOSAL_STEP.Deploy) {
    const salt = normalizeSaltBytes32(job.deposit_salt)
    functionSelector = 'deployDeposit(bytes32)'
    contractAddress = toTronBase58(factory)
    parameter = [{ type: 'bytes32', value: salt }]
  } else {
    const tokenMeta = FindTokenByChainIdsAndSymbol(
      WEB3.getChainIds(job.network === 1, job.chain_id),
      String(job.token_symbol || 'USDT').toUpperCase() as COINS
    )
    if (!tokenMeta || tokenMeta.isMainCoin || !tokenMeta.contractAddress) {
      return { ok: false as const, message: `Token contract not found for ${job.token_symbol}` }
    }
    functionSelector = 'sweepToken(address,uint256)'
    contractAddress = toTronBase58(job.deposit_address)
    parameter = [
      { type: 'address', value: toTronBase58(tokenMeta.contractAddress) },
      { type: 'uint256', value: '0' },
    ]
  }

  let unsigned: Types.Transaction
  try {
    unsigned = await TRON.buildUnsignedContractCall(job.network === 1, {
      from,
      contractAddress,
      functionSelector,
      parameter,
      permissionId,
      feeLimit: 100_000_000,
    })
  } catch (e) {
    return {
      ok: false as const,
      message: e instanceof Error ? e.message : 'Failed to build unsigned sweep call',
    }
  }

  const proposal = await prisma.deposit_sweep_proposals.create({
    data: {
      store_id: params.storeId,
      user_id: params.userId,
      sweep_job_id: job.id,
      order_id: job.order_id,
      chain_id: job.chain_id,
      network: job.network,
      step,
      from_address: from,
      contract_address: contractAddress,
      function_selector: functionSelector,
      permission_id: permissionId,
      threshold,
      unsigned_tx: JSON.stringify(unsigned),
      signatures: '[]',
      proposal_status: PAYOUT_PROPOSAL_STATUS.PendingSignatures,
      status: 1,
    },
  })

  await prisma.deposit_sweep_jobs.update({
    where: { id: job.id },
    data: {
      job_status: step === SWEEP_PROPOSAL_STEP.Deploy ? 'deploy_required' : 'pending',
      last_error: null,
    },
  })

  await prisma.invoice_events.create({
    data: {
      invoice_id: job.invoice_id,
      order_id: job.order_id,
      message: `CREATE2 multisig ${step} proposal #${proposal.id} queued (job #${job.id})`,
      status: 1,
    },
  })

  return {
    ok: true as const,
    idempotent: false,
    completed: false as const,
    job,
    proposal,
    step,
  }
}

export async function signMultisigDepositSweepProposal(params: {
  storeId: number
  proposalId: number
  signerAddress: string
  privateKey: string
}) {
  const proposal = await prisma.deposit_sweep_proposals.findFirst({
    where: {
      id: params.proposalId,
      store_id: params.storeId,
      status: 1,
    },
  })
  if (!proposal) return { ok: false as const, message: 'Proposal not found' }
  if (
    proposal.proposal_status !== PAYOUT_PROPOSAL_STATUS.PendingSignatures &&
    proposal.proposal_status !== PAYOUT_PROPOSAL_STATUS.Ready
  ) {
    return { ok: false as const, message: 'Proposal is not open for signatures' }
  }

  const signatures = parseSignatures(proposal.signatures)
  if (
    signatures.some((s) => sameTronAddress(s.address, params.signerAddress))
  ) {
    return { ok: true as const, idempotent: true, proposal, signatures }
  }

  let tx = JSON.parse(proposal.unsigned_tx) as Types.Transaction
  try {
    tx = await TRON.multiSignTransfer(
      proposal.network === 1,
      tx,
      params.privateKey,
      proposal.permission_id
    )
  } catch (e) {
    return {
      ok: false as const,
      message: e instanceof Error ? e.message : 'multiSign failed',
    }
  }

  const nextSignatures: SweepProposalSignature[] = [
    ...signatures,
    {
      address: params.signerAddress,
      signature: 'attached',
      signedAt: new Date().toISOString(),
    },
  ]
  const ready = nextSignatures.length >= proposal.threshold
  const updated = await prisma.deposit_sweep_proposals.update({
    where: { id: proposal.id },
    data: {
      unsigned_tx: JSON.stringify(tx),
      signatures: JSON.stringify(nextSignatures),
      proposal_status: ready
        ? PAYOUT_PROPOSAL_STATUS.Ready
        : PAYOUT_PROPOSAL_STATUS.PendingSignatures,
    },
  })

  return {
    ok: true as const,
    idempotent: false,
    proposal: updated,
    signatures: nextSignatures,
  }
}

export async function broadcastMultisigDepositSweepProposal(params: {
  storeId: number
  proposalId: number
}) {
  const proposal = await prisma.deposit_sweep_proposals.findFirst({
    where: {
      id: params.proposalId,
      store_id: params.storeId,
      status: 1,
    },
  })
  if (!proposal) return { ok: false as const, message: 'Proposal not found' }

  const signatures = parseSignatures(proposal.signatures)
  if (signatures.length < proposal.threshold) {
    return {
      ok: false as const,
      message: `Need ${proposal.threshold} signatures, have ${signatures.length}`,
    }
  }

  if (proposal.proposal_status === PAYOUT_PROPOSAL_STATUS.Broadcast && proposal.tx) {
    return { ok: true as const, idempotent: true, txHash: proposal.tx, proposal, nextStep: null }
  }

  let txHash = ''
  try {
    const tx = JSON.parse(proposal.unsigned_tx) as Types.Transaction
    txHash = await TRON.broadcastSignedTransaction(proposal.network === 1, tx)
  } catch (e) {
    const message = e instanceof Error ? e.message : 'broadcast failed'
    await prisma.deposit_sweep_proposals.update({
      where: { id: proposal.id },
      data: {
        proposal_status: PAYOUT_PROPOSAL_STATUS.Failed,
        last_error: message.slice(0, 2000),
      },
    })
    await prisma.deposit_sweep_jobs.updateMany({
      where: { id: proposal.sweep_job_id, store_id: params.storeId, status: 1 },
      data: { job_status: 'failed', last_error: message.slice(0, 2000) },
    })
    return { ok: false as const, message }
  }

  if (!txHash) {
    return { ok: false as const, message: 'Broadcast returned empty tx hash' }
  }

  const updated = await prisma.deposit_sweep_proposals.update({
    where: { id: proposal.id },
    data: {
      proposal_status: PAYOUT_PROPOSAL_STATUS.Broadcast,
      tx: txHash,
      last_error: null,
    },
  })

  const job = await prisma.deposit_sweep_jobs.findFirst({
    where: { id: proposal.sweep_job_id, store_id: params.storeId, status: 1 },
  })

  let nextStep: 'sweep' | null = null
  if (proposal.step === SWEEP_PROPOSAL_STEP.Deploy) {
    await prisma.invoices.updateMany({
      where: { id: job?.invoice_id, store_id: params.storeId },
      data: { deposit_deployed: 1 },
    })
    await prisma.deposit_sweep_jobs.updateMany({
      where: { id: proposal.sweep_job_id, store_id: params.storeId, status: 1 },
      data: {
        job_status: 'pending',
        tx_hash: txHash,
        last_error: null,
      },
    })
    nextStep = SWEEP_PROPOSAL_STEP.Sweep
  } else {
    await prisma.deposit_sweep_jobs.updateMany({
      where: { id: proposal.sweep_job_id, store_id: params.storeId, status: 1 },
      data: {
        job_status: 'completed',
        tx_hash: txHash,
        last_error: null,
      },
    })
  }

  if (job) {
    await prisma.invoice_events.create({
      data: {
        invoice_id: job.invoice_id,
        order_id: job.order_id,
        message:
          proposal.step === SWEEP_PROPOSAL_STEP.Deploy
            ? `CREATE2 multisig deploy broadcast (#${proposal.id}) tx=${txHash}`
            : `CREATE2 multisig sweep broadcast (#${proposal.id}) tx=${txHash}`,
        status: 1,
      },
    })
  }

  return {
    ok: true as const,
    idempotent: false,
    txHash,
    proposal: updated,
    nextStep,
  }
}

export async function listMultisigDepositSweepProposals(params: {
  storeId: number
  network?: number
  orderId?: number
  limit?: number
}) {
  const limit = Math.max(1, Math.min(params.limit ?? 50, 100))
  const rows = await prisma.deposit_sweep_proposals.findMany({
    where: {
      store_id: params.storeId,
      status: 1,
      ...(params.network === 1 || params.network === 2 ? { network: params.network } : {}),
      ...(params.orderId ? { order_id: params.orderId } : {}),
    },
    orderBy: { id: 'desc' },
    take: limit,
  })
  return rows.map((row) => {
    const signatures = parseSignatures(row.signatures)
    return {
      id: row.id,
      sweepJobId: row.sweep_job_id,
      orderId: row.order_id,
      step: row.step,
      fromAddress: row.from_address,
      contractAddress: row.contract_address,
      functionSelector: row.function_selector,
      threshold: row.threshold,
      signatureCount: signatures.length,
      proposalStatus: row.proposal_status,
      tx: row.tx,
      lastError: row.last_error,
      createdAt: row.created_at,
    }
  })
}
