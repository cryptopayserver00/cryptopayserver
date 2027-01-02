import { ethers } from 'ethers'
import { prisma } from '@/lib/prisma'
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
import { outboundBlockMessage, screenStoreAddress } from '@/lib/risk/address-screen'
import { isEvmMultisigChain } from '@/lib/create2/supported'
import { sameEvmAddress } from '@/lib/create2/evm-provider'
import {
  buildSafeTxPayload,
  encodeErc20Transfer,
  execSafeTransaction,
  loadSafeMeta,
  parseSafeTxPayload,
  signSafeTx,
} from '@/lib/payout/safe-evm'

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

export async function proposeSafeMultisigPayout(params: {
  storeId: number
  userId: number
  payoutDbId: number
  fromAddress?: string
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

  if (!isEvmMultisigChain(payout.chain_id)) {
    return { ok: false as const, message: 'Safe multisig is supported for EVM chains' }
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

  const safeAddress = String(params.fromAddress || setting.multisig_safe_address || '').trim()
  if (!safeAddress) {
    return { ok: false as const, message: 'Configure the Safe address in payout settings' }
  }

  const existing = await prisma.payout_tx_proposals.findFirst({
    where: {
      payout_id: payout.payout_id,
      status: 1,
      proposal_status: {
        in: [PAYOUT_PROPOSAL_STATUS.PendingSignatures, PAYOUT_PROPOSAL_STATUS.Ready],
      },
    },
  })
  if (existing) {
    return { ok: true as const, idempotent: true, proposal: existing }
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

  const toOk = await WEB3.checkAddress(payout.network === 1, payout.chain_id as CHAINS, payout.address)
  if (!toOk) {
    return { ok: false as const, message: 'Invalid payout destination address' }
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

  let meta
  try {
    meta = await loadSafeMeta({
      chainId: payout.chain_id,
      network: payout.network,
      safeAddress,
    })
  } catch (e) {
    return {
      ok: false as const,
      message: e instanceof Error ? e.message : 'Failed to read Safe',
    }
  }

  const threshold = Math.max(1, Number(setting.multisig_threshold || meta.threshold || 1))
  if (threshold > meta.threshold && meta.threshold > 0) {
    // CPS threshold may be lower than on-chain; on-chain remains authoritative at exec.
  }

  const decimals = Number(token.decimals || 0)
  const amount = ethers.parseUnits(String(cryptoAmount), decimals)
  let to = payout.address
  let value = '0'
  let data = '0x'
  if (token.isMainCoin) {
    to = payout.address
    value = amount.toString()
    data = '0x'
  } else {
    if (!token.contractAddress) {
      return { ok: false as const, message: 'Token contract missing' }
    }
    to = token.contractAddress
    value = '0'
    data = encodeErc20Transfer(payout.address, amount)
  }

  let payload
  try {
    payload = await buildSafeTxPayload({
      chainId: payout.chain_id,
      network: payout.network,
      safeAddress: meta.safe,
      to,
      value,
      data,
    })
  } catch (e) {
    return {
      ok: false as const,
      message: e instanceof Error ? e.message : 'Failed to build Safe transaction',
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
          in: [PAYOUT_PROPOSAL_STATUS.PendingSignatures, PAYOUT_PROPOSAL_STATUS.Ready],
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
        from_address: meta.safe,
        to_address: lockedPayout.address,
        crypto: lockedPayout.crypto,
        crypto_amount: String(cryptoAmount),
        permission_id: 0,
        threshold: Math.max(threshold, meta.threshold || 1),
        unsigned_tx: JSON.stringify(payload),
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

export async function signSafeMultisigProposal(params: {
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

  const nextSignatures: ProposalSignature[] = [
    ...signatures,
    {
      address: signed.address,
      signature: signed.signature,
      signedAt: new Date().toISOString(),
    },
  ]
  const ready = nextSignatures.length >= proposal.threshold
  const updatedCount = await prisma.payout_tx_proposals.updateMany({
    where: {
      id: proposal.id,
      status: 1,
      proposal_status: {
        in: [PAYOUT_PROPOSAL_STATUS.PendingSignatures, PAYOUT_PROPOSAL_STATUS.Ready],
      },
    },
    data: {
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

export async function broadcastSafeMultisigProposal(params: {
  storeId: number
  proposalId: number
  executorPrivateKey: string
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

  const payload = parseSafeTxPayload(proposal.unsigned_tx)
  if (!payload) {
    return { ok: false as const, message: 'Proposal is not a Safe transaction' }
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
          in: [PAYOUT_PROPOSAL_STATUS.PendingSignatures, PAYOUT_PROPOSAL_STATUS.Ready],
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
    await prisma.payout_tx_proposals.updateMany({
      where: {
        id: proposal.id,
        proposal_status: {
          in: [PAYOUT_PROPOSAL_STATUS.PendingSignatures, PAYOUT_PROPOSAL_STATUS.Ready],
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
