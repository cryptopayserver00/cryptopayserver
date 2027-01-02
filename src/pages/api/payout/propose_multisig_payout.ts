import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  rateLimit,
  requireStorePermission,
  STORE_PERMISSION,
} from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { proposeTronMultisigPayout } from '@/lib/payout/multisig-tron'
import { proposeSafeMultisigPayout } from '@/lib/payout/multisig-safe'
import { chainUsesNativeMultisig, proposeChainMultisigPayout } from '@/lib/payout/multisig-chain'
import { loadStoreTronDeployWalletMeta } from '@/lib/create2/store-tron-wallet'
import { isEvmMultisigChain, isTronChain } from '@/lib/create2/supported'
import { getPayoutSettingForChain } from '@/lib/payout/settings'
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
        scope: `propose_multisig_payout:${access.userId}`,
        limit: 30,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const payoutDbId = Number(req.body.id || req.body.payout_db_id)
    if (!payoutDbId) {
      return res.status(200).json({ message: 'Invalid payout id', result: false, data: null })
    }

    const payout = await prisma.payouts.findFirst({
      where: { id: payoutDbId, store_id: access.storeId, status: 1 },
      select: { chain_id: true, network: true },
    })
    if (!payout) {
      return res.status(200).json({ message: 'Payout not found', result: false, data: null })
    }

    let fromAddress = String(req.body.from_address || '').trim()
    let result:
      | Awaited<ReturnType<typeof proposeSafeMultisigPayout>>
      | Awaited<ReturnType<typeof proposeTronMultisigPayout>>
      | Awaited<ReturnType<typeof proposeChainMultisigPayout>>

    if (isEvmMultisigChain(payout.chain_id)) {
      if (!fromAddress) {
        const setting = await getPayoutSettingForChain({
          storeId: access.storeId,
          userId: access.userId,
          chainId: payout.chain_id,
          network: payout.network,
        })
        fromAddress = String(setting?.multisig_safe_address || '').trim()
      }
      result = await proposeSafeMultisigPayout({
        storeId: access.storeId,
        userId: access.userId,
        payoutDbId,
        fromAddress,
      })
    } else if (chainUsesNativeMultisig(payout.chain_id)) {
      result = await proposeChainMultisigPayout({
        storeId: access.storeId,
        userId: access.userId,
        payoutDbId,
        fromAddress: fromAddress || undefined,
      })
    } else {
      if (!isTronChain(payout.chain_id)) {
        return res.status(200).json({
          message: 'Multisig is not available for this chain',
          result: false,
          data: null,
        })
      }
      if (!fromAddress) {
        const network = Number(req.body.network || payout.network)
        if (network !== 1 && network !== 2) {
          return res.status(200).json({
            message: 'from_address or network required',
            result: false,
            data: null,
          })
        }
        const tron = await loadStoreTronDeployWalletMeta({
          userId: access.userId,
          storeId: access.storeId,
          network,
        })
        if (!tron.ok) {
          return res.status(200).json({ message: tron.message, result: false, data: null })
        }
        fromAddress = tron.wallet.address
      }
      result = await proposeTronMultisigPayout({
        storeId: access.storeId,
        userId: access.userId,
        payoutDbId,
        fromAddress,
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
        message: `Multisig payout proposal #${result.proposal.id} needs signatures (threshold ${result.proposal.threshold}).`,
        url: '/payments/payouts',
      })
      await deliverEmailRules({
        storeId: access.storeId,
        trigger: EMAIL_RULE_TRIGGER.PENDING_TX_CREATED,
        vars: {
          ProposalId: result.proposal.id,
          PayoutId: result.proposal.payout_id,
          Status: result.proposal.proposal_status,
          Threshold: result.proposal.threshold,
          FromAddress: result.proposal.from_address,
          ToAddress: result.proposal.to_address,
        },
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: result.proposal.id,
        payoutId: result.proposal.payout_id,
        proposalStatus: result.proposal.proposal_status,
        threshold: result.proposal.threshold,
        permissionId: result.proposal.permission_id,
        fromAddress: result.proposal.from_address,
        toAddress: result.proposal.to_address,
        crypto: result.proposal.crypto,
        cryptoAmount: result.proposal.crypto_amount,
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
