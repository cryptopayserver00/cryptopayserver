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
import { LOCKED_TX_OPTIONS, lockPayoutRow, lockPayoutRowByPayoutId } from '@/lib/db/row-lock'
import {
  closeOpenPayoutProposals,
  isExecutablePayoutStatus,
} from '@/lib/payout/cancel-proposals'
import type { Types } from 'tronweb'
import { outboundBlockMessage, screenStoreAddress } from '@/lib/risk/address-screen'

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

  const destScreen = await screenStoreAddress({
    network: payout.network,
    chainId: payout.chain_id,
    address: payout.address,
  })
  const destBlock = outboundBlockMessage(destScreen)
  if (destBlock) {
    return { ok: false as const, message: destBlock }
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

    const lockedPayout = await tx.payouts.findFirst({
      where: { id: payout.id, store_id: params.storeId, status: 1 },
    })
    if (!lockedPayout) {
      return { ok: false as const, message: 'Payout not found' }
    }
    if (!isExecutablePayoutStatus(lockedPayout.payout_status)) {
      return { ok: false as const, message: 'Payout is not ready for multisig execution' }
    }

    const existingLocked = await tx.payout_tx_proposals.findFirst({
      where: {
        payout_id: lockedPayout.payout_id,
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
        payout_id: lockedPayout.payout_id,
        chain_id: lockedPayout.chain_id,
        network: lockedPayout.network,
        from_address: params.fromAddress,
        to_address: lockedPayout.address,
        crypto: lockedPayout.crypto,
        crypto_amount: String(cryptoAmount),
        permission_id: permissionId,
        threshold,
        unsigned_tx: JSON.stringify(unsigned),
        signatures: '[]',
        proposal_status: PAYOUT_PROPOSAL_STATUS.PendingSignatures,
        status: 1,
      },
    })

    if (lockedPayout.payout_status === PAYOUT_STATUS.AwaitingPayment) {
      await tx.payouts.updateMany({
        where: {
          id: lockedPayout.id,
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

  const payout = await prisma.payouts.findFirst({
    where: {
      payout_id: proposal.payout_id,
      store_id: params.storeId,
      status: 1,
    },
  })
  if (!payout || !isExecutablePayoutStatus(payout.payout_status)) {
    await closeOpenPayoutProposals(prisma, [proposal.payout_id])
    return { ok: false as const, message: 'Payout is not ready for multisig execution' }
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
  const updatedCount = await prisma.payout_tx_proposals.updateMany({
    where: {
      id: proposal.id,
      status: 1,
      proposal_status: {
        in: [
          PAYOUT_PROPOSAL_STATUS.PendingSignatures,
          PAYOUT_PROPOSAL_STATUS.Ready,
        ],
      },
    },
    data: {
      unsigned_tx: JSON.stringify(tx),
      signatures: JSON.stringify(nextSignatures),
      proposal_status: ready
        ? PAYOUT_PROPOSAL_STATUS.Ready
        : PAYOUT_PROPOSAL_STATUS.PendingSignatures,
    },
  })
  if (updatedCount.count === 0) {
    return { ok: false as const, message: 'Proposal is not open for signatures' }
  }
  const updated = await prisma.payout_tx_proposals.findFirst({
    where: { id: proposal.id, status: 1 },
  })
  if (!updated) {
    return { ok: false as const, message: 'Proposal not found' }
  }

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

  const broadcastScreen = await screenStoreAddress({
    network: proposal.network,
    chainId: proposal.chain_id,
    address: proposal.to_address,
  })
  const broadcastBlock = outboundBlockMessage(broadcastScreen)
  if (broadcastBlock) {
    return { ok: false as const, message: broadcastBlock }
  }

  const executable = await prisma.$transaction(async (tx) => {
    const locked = await lockPayoutRowByPayoutId(tx, proposal.payout_id)
    if (!locked) {
      return { ok: false as const, message: 'Payout not found' }
    }
    const payout = await tx.payouts.findFirst({
      where: {
        payout_id: proposal.payout_id,
        store_id: params.storeId,
        status: 1,
      },
    })
    if (!payout || !isExecutablePayoutStatus(payout.payout_status)) {
      await closeOpenPayoutProposals(tx, [proposal.payout_id])
      return { ok: false as const, message: 'Payout is not ready for multisig execution' }
    }
    const openProposal = await tx.payout_tx_proposals.findFirst({
      where: {
        id: proposal.id,
        store_id: params.storeId,
        status: 1,
        proposal_status: {
          in: [
            PAYOUT_PROPOSAL_STATUS.PendingSignatures,
            PAYOUT_PROPOSAL_STATUS.Ready,
          ],
        },
      },
    })
    if (!openProposal) {
      return { ok: false as const, message: 'Proposal is not open for broadcast' }
    }
    return { ok: true as const, proposal: openProposal }
  }, LOCKED_TX_OPTIONS)

  if (!executable.ok) {
    return executable
  }

  const payoutBeforeSend = await prisma.payouts.findFirst({
    where: {
      payout_id: proposal.payout_id,
      store_id: params.storeId,
      status: 1,
    },
  })
  const proposalBeforeSend = await prisma.payout_tx_proposals.findFirst({
    where: {
      id: proposal.id,
      store_id: params.storeId,
      status: 1,
    },
  })
  if (
    !payoutBeforeSend ||
    !isExecutablePayoutStatus(payoutBeforeSend.payout_status) ||
    !proposalBeforeSend ||
    (proposalBeforeSend.proposal_status !== PAYOUT_PROPOSAL_STATUS.PendingSignatures &&
      proposalBeforeSend.proposal_status !== PAYOUT_PROPOSAL_STATUS.Ready)
  ) {
    await closeOpenPayoutProposals(prisma, [proposal.payout_id])
    return { ok: false as const, message: 'Payout is not ready for multisig execution' }
  }

  let txHash = ''
  try {
    const tx = JSON.parse(proposalBeforeSend.unsigned_tx) as Types.Transaction
    txHash = await TRON.broadcastSignedTransaction(proposalBeforeSend.network === 1, tx)
  } catch (e) {
    const message = e instanceof Error ? e.message : 'broadcast failed'
    await prisma.payout_tx_proposals.updateMany({
      where: {
        id: proposal.id,
        proposal_status: {
          in: [
            PAYOUT_PROPOSAL_STATUS.PendingSignatures,
            PAYOUT_PROPOSAL_STATUS.Ready,
          ],
        },
      },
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

  const updatedCount = await prisma.payout_tx_proposals.updateMany({
    where: {
      id: proposal.id,
      status: 1,
    },
    data: {
      proposal_status: PAYOUT_PROPOSAL_STATUS.Broadcast,
      tx: txHash,
      last_error: null,
    },
  })
  const updated = await prisma.payout_tx_proposals.findFirst({
    where: { id: proposal.id, status: 1 },
  })
  if (!updated || updatedCount.count === 0) {
    return { ok: false as const, message: 'Proposal not found' }
  }

  await prisma.payouts.updateMany({
    where: {
      payout_id: proposal.payout_id,
      store_id: params.storeId,
      status: 1,
      payout_status: {
        in: [PAYOUT_STATUS.AwaitingPayment, PAYOUT_STATUS.InProgress],
      },
    },
    data: {
      tx: txHash,
      payout_status: PAYOUT_STATUS.InProgress,
    },
  })

  return { ok: true as const, idempotent: false, txHash, proposal: updated }
}
