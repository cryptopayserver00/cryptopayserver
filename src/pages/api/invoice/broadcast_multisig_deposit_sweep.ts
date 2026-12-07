import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  forbidden,
  getStoreAccess,
  rateLimit,
  requireAuth,
  STORE_PERMISSION,
  storeAccessHasPermission,
} from '@/lib/auth'
import { broadcastMultisigDepositSweepProposal } from '@/lib/escrow/multisig-sweep-tron'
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

    const auth = await requireAuth(req, res)
    if (!auth) return

    const storeId = Number(req.body.store_id)
    if (!storeId) {
      return res.status(200).json({ message: 'Invalid store_id', result: false, data: null })
    }

    const access = await getStoreAccess(storeId, auth.userId)
    if (
      !access ||
      (!storeAccessHasPermission(access, STORE_PERMISSION.ModifyInvoices) &&
        !storeAccessHasPermission(access, STORE_PERMISSION.ManagePayouts))
    ) {
      return forbidden(res, 'Insufficient store permission')
    }

    if (
      !(await rateLimit(req, res, {
        scope: `broadcast_multisig_deposit_sweep:${storeId}`,
        limit: 30,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const proposalId = Number(req.body.proposal_id)
    if (!proposalId) {
      return res.status(200).json({ message: 'Invalid proposal_id', result: false, data: null })
    }

    const result = await broadcastMultisigDepositSweepProposal({
      storeId,
      proposalId,
    })

    if (!result.ok) {
      return res.status(200).json({ message: result.message, result: false, data: null })
    }

    if (!result.idempotent) {
      await createStoreOwnerNotification({
        storeId,
        userId: auth.userId,
        network: Number(result.proposal.network) === 1 ? 1 : 2,
        settingId: NOTIFICATION_SETTING_ID.MULTISIG_SIGNATURES,
        label: NOTIFICATION_TYPE.Multisig,
        message: `Multisig CREATE2 proposal #${result.proposal.id} broadcast${
          result.txHash ? `: ${result.txHash}` : ''
        }${result.nextStep ? ` (next: ${result.nextStep})` : ''}.`,
        url: '/payments/invoices',
      })
      await createStoreOwnerNotification({
        storeId,
        userId: auth.userId,
        network: Number(result.proposal.network) === 1 ? 1 : 2,
        settingId: NOTIFICATION_SETTING_ID.DEPOSIT_SWEEP,
        label: NOTIFICATION_TYPE.Sweep,
        message: `CREATE2 multisig step broadcast for proposal #${result.proposal.id}${
          result.txHash ? ` tx=${result.txHash}` : ''
        }.`,
        url: '/payments/invoices',
      })
      await deliverEmailRules({
        storeId,
        trigger: EMAIL_RULE_TRIGGER.PENDING_TX_BROADCAST,
        vars: {
          ProposalId: result.proposal.id,
          Status: result.proposal.proposal_status,
          TxHash: result.txHash || '',
          NextStep: result.nextStep || '',
        },
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        proposalId: result.proposal.id,
        proposalStatus: result.proposal.proposal_status,
        txHash: result.txHash,
        nextStep: result.nextStep,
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
