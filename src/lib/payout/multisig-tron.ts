import { prisma } from '@/lib/prisma'
import { TRON } from '@/packages/web3/chain/tron'
import { FindTokenByChainIdsAndSymbol } from '@/utils/web3'
import { WEB3 } from '@/packages/web3'
import { CHAINS, COINS } from '@/packages/constants/blockchain'
import {
  PAYOUT_MODE,
  PAYOUT_PROPOSAL_STATUS,
  PAYOUT_STATUS,
} from '@/packages/constants'
import { getPayoutSettingForChain } from '@/lib/payout/settings'
import { normalizePayoutMode } from '@/lib/payout/executor'
import { LOCKED_TX_OPTIONS, lockPayoutRow } from '@/lib/db/row-lock'
import type { Types } from 'tronweb'

export type ProposalSignature = {
  address: string
  signature: string
  signedAt: string
}

function parseSignatures(raw: string): ProposalSignature[] {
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

export async function proposeTronMultisigPayout(params: {
  storeId: number
  userId: number
  payoutDbId: number
  fromAddress: string
}) {
  const payout = await prisma.payouts.findFirst({
    where: {
      id: params.payoutDbId,
      store_id: params.storeId,
      status: 1,
    },
  })
  if (!payout) return { ok: false as const, message: 'Payout not found' }

  if (
    payout.payout_status !== PAYOUT_STATUS.AwaitingPayment &&
    payout.payout_status !== PAYOUT_STATUS.InProgress
  ) {
    return { ok: false as const, message: 'Payout is not ready for multisig execution' }
  }

  if (Number(payout.chain_id) !== CHAINS.TRON) {
    return { ok: false as const, message: 'Multisig proposals currently support Tron only' }
  }

  const setting = await getPayoutSettingForChain({
    storeId: params.storeId,
    userId: params.userId,
    chainId: payout.chain_id,
    network: payout.network,
  })
  if (!setting || normalizePayoutMode(setting.payout_mode) !== PAYOUT_MODE.Multisig) {
    return { ok: false as const, message: 'Payout mode is not multisig for this chain' }
  }

  const existing = await prisma.payout_tx_proposals.findFirst({
    where: {
      payout_id: payout.payout_id,
      status: 1,
      proposal_status: {
        in: [
          PAYOUT_PROPOSAL_STATUS.PendingSignatures,
          PAYOUT_PROPOSAL_STATUS.Ready,
        ],
      },
    },
  })
  if (existing) {
    return {
      ok: true as const,
      idempotent: true,
      proposal: existing,
    }
  }

  const cryptoAmount = payout.crypto_amount
  if (cryptoAmount == null || !(Number(cryptoAmount) > 0)) {
    return { ok: false as const, message: 'Payout crypto_amount is required' }
  }

  const token = FindTokenByChainIdsAndSymbol(
    WEB3.getChainIds(payout.network === 1, payout.chain_id),
    payout.crypto as COINS
  )
  if (!token) {
    return { ok: false as const, message: 'Unsupported payout crypto' }
  }

  const fromOk = await WEB3.checkAddress(
    payout.network === 1,
    payout.chain_id as CHAINS,
    params.fromAddress
  )
  const toOk = await WEB3.checkAddress(
    payout.network === 1,
    payout.chain_id as CHAINS,
    payout.address
  )
  if (!fromOk || !toOk) {
    return { ok: false as const, message: 'Invalid from/to address' }
  }

  const permissionId = Number(setting.multisig_permission_id || 2)
  const threshold = Math.max(1, Number(setting.multisig_threshold || 2))

  let unsigned: Types.Transaction
  try {
    unsigned = await TRON.buildUnsignedTransfer(payout.network === 1, {
      from: params.fromAddress,
      to: payout.address,
      value: String(cryptoAmount),
      contractAddress: token.isMainCoin ? undefined : token.contractAddress,
      permissionId,
    })
  } catch (e) {
    return {
      ok: false as const,
      message: e instanceof Error ? e.message : 'Failed to build unsigned transfer',
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    const locked = await lockPayoutRow(tx, payout.id)
    if (!locked) {
      return { ok: false as const, message: 'Payout not found' }
    }

    const existingLocked = await tx.payout_tx_proposals.findFirst({
      where: {
        payout_id: payout.payout_id,
        status: 1,
        proposal_status: {
          in: [
            PAYOUT_PROPOSAL_STATUS.PendingSignatures,
            PAYOUT_PROPOSAL_STATUS.Ready,
          ],
        },
      },
    })
    if (existingLocked) {
      return { ok: true as const, idempotent: true, proposal: existingLocked }
    }

    const proposal = await tx.payout_tx_proposals.create({
      data: {
        store_id: params.storeId,
        user_id: params.userId,
        payout_id: payout.payout_id,
        chain_id: payout.chain_id,
        network: payout.network,
        from_address: params.fromAddress,
        to_address: payout.address,
        crypto: payout.crypto,
        crypto_amount: String(cryptoAmount),
        permission_id: permissionId,
        threshold,
        unsigned_tx: JSON.stringify(unsigned),
        signatures: '[]',
        proposal_status: PAYOUT_PROPOSAL_STATUS.PendingSignatures,
        status: 1,
      },
    })

    if (payout.payout_status === PAYOUT_STATUS.AwaitingPayment) {
      await tx.payouts.updateMany({
        where: {
          id: payout.id,
          status: 1,
          payout_status: PAYOUT_STATUS.AwaitingPayment,
        },
        data: { payout_status: PAYOUT_STATUS.InProgress },
      })
    }

    return { ok: true as const, idempotent: false, proposal }
  }, LOCKED_TX_OPTIONS)

  return created
}

export async function signTronMultisigProposal(params: {
  storeId: number
  proposalId: number
  signerAddress: string
  privateKey: string
}) {
  const proposal = await prisma.payout_tx_proposals.findFirst({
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
  if (signatures.some((s) => s.address.toLowerCase() === params.signerAddress.toLowerCase())) {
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

  const nextSignatures: ProposalSignature[] = [
    ...signatures,
    {
      address: params.signerAddress,
      signature: 'attached',
      signedAt: new Date().toISOString(),
    },
  ]

  // Persist the multi-signed transaction blob (Tron accumulates signature array on the tx).
  const ready = nextSignatures.length >= proposal.threshold
  const updated = await prisma.payout_tx_proposals.update({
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

export async function broadcastTronMultisigProposal(params: {
  storeId: number
  proposalId: number
}) {
  const proposal = await prisma.payout_tx_proposals.findFirst({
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
    return { ok: true as const, idempotent: true, txHash: proposal.tx, proposal }
  }

  let txHash = ''
  try {
    const tx = JSON.parse(proposal.unsigned_tx) as Types.Transaction
    txHash = await TRON.broadcastSignedTransaction(proposal.network === 1, tx)
  } catch (e) {
    const message = e instanceof Error ? e.message : 'broadcast failed'
    await prisma.payout_tx_proposals.update({
      where: { id: proposal.id },
      data: {
        proposal_status: PAYOUT_PROPOSAL_STATUS.Failed,
        last_error: message.slice(0, 2000),
      },
    })
    return { ok: false as const, message }
  }

  if (!txHash) {
    return { ok: false as const, message: 'Broadcast returned empty tx hash' }
  }

  const updated = await prisma.payout_tx_proposals.update({
    where: { id: proposal.id },
    data: {
      proposal_status: PAYOUT_PROPOSAL_STATUS.Broadcast,
      tx: txHash,
      last_error: null,
    },
  })

  await prisma.payouts.updateMany({
    where: {
      payout_id: proposal.payout_id,
      store_id: params.storeId,
      status: 1,
    },
    data: {
      tx: txHash,
      payout_status: PAYOUT_STATUS.InProgress,
    },
  })

  return { ok: true as const, idempotent: false, txHash, proposal: updated }
}
