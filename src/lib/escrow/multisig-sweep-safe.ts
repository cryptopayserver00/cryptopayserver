import { prisma } from '@/lib/prisma'
import { FindTokenByChainIdsAndSymbol } from '@/utils/web3'
import { WEB3 } from '@/packages/web3'
import { COINS } from '@/packages/constants/blockchain'
import { PAYOUT_PROPOSAL_STATUS } from '@/packages/constants'
import { getPayoutSettingForChain } from '@/lib/payout/settings'
import {
  getOrCreateEscrowSettings,
  isEscrowPayoutsPaused,
  withCreate2ForChain,
} from '@/lib/escrow/settings'
import { queueDepositSweepJob } from '@/lib/escrow/sweep'
import { evmContractHasBytecode, encodeDeployDepositCalldata, encodeSweepNativeCalldata, encodeSweepTokenCalldata } from '@/lib/create2/sweep-evm'
import { isEvmCreate2Chain } from '@/lib/create2/supported'
import { sameEvmAddress } from '@/lib/create2/evm-provider'
import {
  buildSafeTxPayload,
  execSafeTransaction,
  loadSafeMeta,
  parseSafeTxPayload,
  signSafeTx,
} from '@/lib/payout/safe-evm'
import type { CpsNetworkId } from '@/lib/network'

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

async function resolveNextStep(params: {
  chainId: number
  network: number
  depositAddress: string
  depositDeployed: number | null
}): Promise<'deploy' | 'sweep'> {
  if (params.depositDeployed === 1) return SWEEP_PROPOSAL_STEP.Sweep
  const hasCode = await evmContractHasBytecode({
    chainId: params.chainId,
    network: params.network,
    address: params.depositAddress,
  })
  return hasCode ? SWEEP_PROPOSAL_STEP.Sweep : SWEEP_PROPOSAL_STEP.Deploy
}

export async function proposeSafeMultisigDepositSweep(params: {
  storeId: number
  userId: number
  orderId?: number
  jobId?: number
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
  if (!isEvmCreate2Chain(job.chain_id)) {
    return { ok: false as const, message: 'Safe CREATE2 sweeps are supported for EVM chains' }
  }

  const network = (job.network === 1 ? 1 : 2) as CpsNetworkId
  const create2 = withCreate2ForChain(settings, job.chain_id, network)
  const factory = String(create2.create2_factory_address || '').trim()
  const treasury = String(create2.create2_treasury_address || '').trim()
  if (!factory || !treasury) {
    return {
      ok: false as const,
      message: `CREATE2 factory/treasury not configured for chain=${job.chain_id} network=${network}`,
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
      chainId: job.chain_id,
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

  let meta
  try {
    meta = await loadSafeMeta({
      chainId: job.chain_id,
      network: job.network,
      safeAddress: treasury,
    })
  } catch (e) {
    return {
      ok: false as const,
      message:
        e instanceof Error
          ? `CREATE2 treasury must be a Safe for EVM multisig sweep: ${e.message}`
          : 'CREATE2 treasury must be a Safe for EVM multisig sweep',
    }
  }

  const threshold = Math.max(
    1,
    Number(payoutSetting?.multisig_threshold || meta.threshold || 1)
  )

  let to = factory
  let data = '0x'
  let functionSelector = 'deployDeposit(bytes32)'
  if (step === SWEEP_PROPOSAL_STEP.Deploy) {
    to = factory
    data = encodeDeployDepositCalldata(job.deposit_salt)
    functionSelector = 'deployDeposit(bytes32)'
  } else {
    const tokenMeta = FindTokenByChainIdsAndSymbol(
      WEB3.getChainIds(job.network === 1, job.chain_id),
      String(job.token_symbol || 'USDT').toUpperCase() as COINS
    )
    if (!tokenMeta) {
      return { ok: false as const, message: `Token not found for ${job.token_symbol}` }
    }
    to = job.deposit_address
    if (tokenMeta.isMainCoin) {
      data = encodeSweepNativeCalldata(0)
      functionSelector = 'sweepNative(uint256)'
    } else {
      if (!tokenMeta.contractAddress) {
        return { ok: false as const, message: `Token contract not found for ${job.token_symbol}` }
      }
      data = encodeSweepTokenCalldata(String(tokenMeta.contractAddress).trim(), 0)
      functionSelector = 'sweepToken(address,uint256)'
    }
  }

  let payload
  try {
    payload = await buildSafeTxPayload({
      chainId: job.chain_id,
      network: job.network,
      safeAddress: meta.safe,
      to,
      value: '0',
      data,
    })
  } catch (e) {
    return {
      ok: false as const,
      message: e instanceof Error ? e.message : 'Failed to build Safe sweep transaction',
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
      from_address: meta.safe,
      contract_address: to,
      function_selector: functionSelector,
      permission_id: 0,
      threshold: Math.max(threshold, meta.threshold || 1),
      unsigned_tx: JSON.stringify(payload),
      signatures: '[]',
      proposal_status: PAYOUT_PROPOSAL_STATUS.PendingSignatures,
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

export async function signSafeMultisigDepositSweepProposal(params: {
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

  const payload = parseSafeTxPayload(proposal.unsigned_tx)
  if (!payload) {
    return { ok: false as const, message: 'Proposal is not a Safe transaction' }
  }

  const signatures = parseSignatures(proposal.signatures)
  if (signatures.some((s) => sameEvmAddress(s.address, params.signerAddress))) {
    return { ok: true as const, idempotent: true, proposal, signatures }
  }

  let meta
  try {
    meta = await loadSafeMeta({
      chainId: proposal.chain_id,
      network: proposal.network,
      safeAddress: payload.safe,
    })
  } catch (e) {
    return {
      ok: false as const,
      message: e instanceof Error ? e.message : 'Failed to read Safe',
    }
  }
  if (!meta.owners.some((owner) => sameEvmAddress(owner, params.signerAddress))) {
    return { ok: false as const, message: 'Signer is not a Safe owner' }
  }

  let signed
  try {
    signed = await signSafeTx({
      chainId: proposal.chain_id,
      network: proposal.network,
      payload,
      privateKey: params.privateKey,
    })
  } catch (e) {
    return {
      ok: false as const,
      message: e instanceof Error ? e.message : 'Safe signature failed',
    }
  }
  if (!sameEvmAddress(signed.address, params.signerAddress)) {
    return { ok: false as const, message: 'Signer key does not match signer address' }
  }

  const nextSignatures: SweepProposalSignature[] = [
    ...signatures,
    {
      address: signed.address,
      signature: signed.signature,
      signedAt: new Date().toISOString(),
    },
  ]
  const ready = nextSignatures.length >= proposal.threshold
  const updated = await prisma.deposit_sweep_proposals.update({
    where: { id: proposal.id },
    data: {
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

export async function broadcastSafeMultisigDepositSweepProposal(params: {
  storeId: number
  proposalId: number
  executorPrivateKey: string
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

  const payload = parseSafeTxPayload(proposal.unsigned_tx)
  if (!payload) {
    return { ok: false as const, message: 'Proposal is not a Safe transaction' }
  }

  let txHash = ''
  try {
    txHash = await execSafeTransaction({
      chainId: proposal.chain_id,
      network: proposal.network,
      payload,
      signatures,
      executorPrivateKey: params.executorPrivateKey,
    })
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
            ? `CREATE2 Safe deploy broadcast (#${proposal.id}) tx=${txHash}`
            : `CREATE2 Safe sweep broadcast (#${proposal.id}) tx=${txHash}`,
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
