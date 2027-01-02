import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  rateLimit,
  requireAccountPassword,
  requireStorePermission,
  requireWalletPasswordIfSet,
  STORE_PERMISSION,
} from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { broadcastTronMultisigProposal } from '@/lib/payout/multisig-tron'
import { broadcastSafeMultisigProposal } from '@/lib/payout/multisig-safe'
import {
  broadcastChainMultisigProposal,
  chainUsesNativeMultisig,
} from '@/lib/payout/multisig-chain'
import { isEvmMultisigChain } from '@/lib/create2/supported'
import { loadStoreEvmDeployWallet } from '@/lib/create2/store-evm-wallet'
import { loadStorePaymentWallet } from '@/lib/payout/store-payment-wallet'
import { createStoreOwnerNotification } from '@/lib/notifications/notify'
import { deliverEmailRules } from '@/lib/email/deliver-rules'
import {
  EMAIL_RULE_TRIGGER,
  NOTIFICATION_SETTING_ID,
  NOTIFICATION_TYPE,
} from '@/packages/constants'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.body.store_id,
      STORE_PERMISSION.ManagePayouts,
      req.body.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: `broadcast_multisig_payout:${access.userId}`,
        limit: 20,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    if (
      !(await requireAccountPassword(
        req,
        res,
        access.userId,
        req.body.account_password || req.body.password,
        'Account password required to broadcast multisig payout'
      ))
    ) {
      return
    }

    const proposalId = Number(req.body.proposal_id)
    if (!proposalId) {
      return res.status(200).json({ message: 'Invalid proposal_id', result: false, data: null })
    }

    const proposal = await prisma.payout_tx_proposals.findFirst({
      where: { id: proposalId, store_id: access.storeId, status: 1 },
      select: { chain_id: true, network: true },
    })
    if (!proposal) {
      return res.status(200).json({ message: 'Proposal not found', result: false, data: null })
    }

    let result:
      | Awaited<ReturnType<typeof broadcastTronMultisigProposal>>
      | Awaited<ReturnType<typeof broadcastSafeMultisigProposal>>
      | Awaited<ReturnType<typeof broadcastChainMultisigProposal>>
    if (isEvmMultisigChain(proposal.chain_id)) {
      const loaded = await loadStoreEvmDeployWallet({
        userId: access.userId,
        storeId: access.storeId,
        network: proposal.network,
        chainId: proposal.chain_id,
      })
      if (!loaded.ok) {
        return res.status(200).json({ message: loaded.message, result: false, data: null })
      }
      const walletRow = await prisma.wallets.findFirst({
        where: { id: loaded.wallet.walletId, user_id: access.userId, status: 1 },
        select: { id: true, password: true },
      })
      if (!walletRow) {
        return res.status(200).json({ message: 'Wallet not found', result: false, data: null })
      }
      if (!String(req.body.wallet_password || '').trim()) {
        return res.status(200).json({
          message: 'Wallet password required',
          result: false,
          data: { walletId: walletRow.id, needsWalletPassword: true },
        })
      }
      if (!(await requireWalletPasswordIfSet(req, res, walletRow, req.body.wallet_password))) {
        return
      }
      result = await broadcastSafeMultisigProposal({
        storeId: access.storeId,
        proposalId,
        executorPrivateKey: loaded.wallet.privateKey,
      })
    } else if (chainUsesNativeMultisig(proposal.chain_id)) {
      const loaded = await loadStorePaymentWallet({
        userId: access.userId,
        storeId: access.storeId,
        chainId: proposal.chain_id,
        network: proposal.network,
      })
      if (!loaded.ok) {
        return res.status(200).json({ message: loaded.message, result: false, data: null })
      }
      const walletRow = await prisma.wallets.findFirst({
        where: { id: loaded.wallet.walletId, user_id: access.userId, status: 1 },
        select: { id: true, password: true },
      })
      if (!walletRow) {
        return res.status(200).json({ message: 'Wallet not found', result: false, data: null })
      }
      if (!String(req.body.wallet_password || '').trim()) {
        return res.status(200).json({
          message: 'Wallet password required',
          result: false,
          data: { walletId: walletRow.id, needsWalletPassword: true },
        })
      }
      if (!(await requireWalletPasswordIfSet(req, res, walletRow, req.body.wallet_password))) {
        return
      }
      result = await broadcastChainMultisigProposal({
        storeId: access.storeId,
        userId: access.userId,
        proposalId,
        executorPrivateKey: loaded.wallet.privateKey,
        executorMnemonic: loaded.wallet.mnemonic,
      })
    } else {
      result = await broadcastTronMultisigProposal({
        storeId: access.storeId,
        proposalId,
      })
    }

    if (!result.ok) {
      return res.status(200).json({ message: result.message, result: false, data: null })
    }

    if (!result.idempotent) {
      await createStoreOwnerNotification({
        storeId: access.storeId,
        userId: access.userId,
        network: Number(result.proposal.network) === 1 ? 1 : 2,
        settingId: NOTIFICATION_SETTING_ID.MULTISIG_SIGNATURES,
        label: NOTIFICATION_TYPE.Multisig,
        message: `Multisig payout proposal #${result.proposal.id} broadcast${
          result.txHash ? `: ${result.txHash}` : ''
        }.`,
        url: '/payments/payouts',
      })
      await createStoreOwnerNotification({
        storeId: access.storeId,
        userId: access.userId,
        network: Number(result.proposal.network) === 1 ? 1 : 2,
        settingId: NOTIFICATION_SETTING_ID.PAYOUT_UPDATES,
        label: NOTIFICATION_TYPE.Payouts,
        message: `Payout multisig broadcast for proposal #${result.proposal.id}${
          result.txHash ? ` tx=${result.txHash}` : ''
        }.`,
        url: '/payments/payouts',
      })
      await deliverEmailRules({
        storeId: access.storeId,
        trigger: EMAIL_RULE_TRIGGER.PENDING_TX_BROADCAST,
        vars: {
          ProposalId: result.proposal.id,
          PayoutId: result.proposal.payout_id,
          Status: result.proposal.proposal_status,
          TxHash: result.txHash || '',
        },
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: result.proposal.id,
        proposalStatus: result.proposal.proposal_status,
        txHash: result.txHash,
        idempotent: result.idempotent,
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
