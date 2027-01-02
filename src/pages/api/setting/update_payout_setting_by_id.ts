import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { prisma } from '@/lib/prisma'
import {
  rateLimit,
  forbidden,
  getStoreAccess,
  requireAuth,
  STORE_PERMISSION,
  storeAccessHasPermission,
} from '@/lib/auth'
import { normalizePayoutMode } from '@/lib/payout/executor'
import { AUDIT_ACTION, AUDIT_CATEGORY, PAYOUT_MODE } from '@/packages/constants'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { isEvmAddress } from '@/lib/create2/evm-provider'
import { isEvmMultisigChain, isMultisigSupportedChain } from '@/lib/create2/supported'
import { WEB3 } from '@/packages/web3'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { parseCpsNetworkId } from '@/lib/network'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.PUT) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const session = await requireAuth(req, res)
    if (!session) return

    if (!(await rateLimit(req, res, { scope: `update_payout_setting_by_id:${session.userId}`, limit: 60, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const id = Number(req.body.id)
    if (!id) {
      return res.status(200).json({ message: 'Invalid id', result: false, data: null })
    }
    const owned = await prisma.payout_settings.findFirst({
      where: { id, status: 1 },
      select: { id: true, store_id: true, network: true, chain_id: true, auto_send: true },
    })
    if (!owned) {
      return forbidden(res)
    }

    const access = await getStoreAccess(owned.store_id, session.userId)
    if (!access || !storeAccessHasPermission(access, STORE_PERMISSION.ModifyStores)) {
      return forbidden(res, 'Insufficient store permission')
    }

    const expectedNetwork = parseCpsNetworkId(req.body.network)
    if (expectedNetwork && Number(owned.network) !== expectedNetwork) {
      return res.status(200).json({
        message: `Payout setting belongs to network=${owned.network}, but request sent network=${expectedNetwork}. Switch network in the UI and reopen the row.`,
        result: false,
        data: null,
      })
    }

    let updateData: { [key: string]: any } = {}

    if (
      req.body.show_approve_payout_process !== undefined &&
      req.body.show_approve_payout_process !== null &&
      req.body.show_approve_payout_process !== ''
    ) {
      updateData.show_approve_payout_process = Number(req.body.show_approve_payout_process)
    }
    if (req.body.interval !== undefined && req.body.interval !== null && req.body.interval !== '') {
      updateData.interval = Number(req.body.interval)
    }
    if (
      req.body.fee_block_target !== undefined &&
      req.body.fee_block_target !== null &&
      req.body.fee_block_target !== ''
    ) {
      updateData.fee_block_target = Number(req.body.fee_block_target)
    }
    if (req.body.threshold !== undefined && req.body.threshold !== null && req.body.threshold !== '') {
      updateData.threshold = Number(req.body.threshold)
    }
    if (
      req.body.auto_send !== undefined &&
      req.body.auto_send !== null &&
      req.body.auto_send !== ''
    ) {
      updateData.auto_send = Number(req.body.auto_send) === 1 ? 1 : 2
    }
    if (req.body.payout_mode !== undefined && req.body.payout_mode !== null) {
      const mode = normalizePayoutMode(req.body.payout_mode)
      updateData.payout_mode = mode
    }
    if (
      req.body.multisig_permission_id !== undefined &&
      req.body.multisig_permission_id !== null &&
      req.body.multisig_permission_id !== ''
    ) {
      updateData.multisig_permission_id = Number(req.body.multisig_permission_id)
    }
    if (
      req.body.multisig_threshold !== undefined &&
      req.body.multisig_threshold !== null &&
      req.body.multisig_threshold !== ''
    ) {
      const threshold = Number(req.body.multisig_threshold)
      if (!Number.isFinite(threshold) || threshold < 1) {
        return res.status(200).json({
          message: 'multisig_threshold must be >= 1',
          result: false,
          data: null,
        })
      }
      updateData.multisig_threshold = threshold
    }
    if (req.body.multisig_signers !== undefined && req.body.multisig_signers !== null) {
      let signers: string[] = []
      if (Array.isArray(req.body.multisig_signers)) {
        signers = req.body.multisig_signers.map((s: unknown) => String(s || '').trim()).filter(Boolean)
      } else if (typeof req.body.multisig_signers === 'string') {
        try {
          const parsed = JSON.parse(req.body.multisig_signers)
          if (Array.isArray(parsed)) {
            signers = parsed.map((s) => String(s || '').trim()).filter(Boolean)
          } else {
            signers = String(req.body.multisig_signers)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          }
        } catch {
          signers = String(req.body.multisig_signers)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        }
      }
      updateData.multisig_signers = JSON.stringify(signers)
    }
    if (req.body.multisig_safe_address !== undefined && req.body.multisig_safe_address !== null) {
      const safeAddress = String(req.body.multisig_safe_address || '').trim()
      if (safeAddress) {
        if (isEvmMultisigChain(owned.chain_id)) {
          if (!isEvmAddress(safeAddress)) {
            return res.status(200).json({
              message: 'multisig_safe_address must be a 0x EVM address',
              result: false,
              data: null,
            })
          }
        } else {
          const ok = await WEB3.checkAddress(
            owned.network === 1,
            owned.chain_id as CHAINS,
            safeAddress
          )
          if (!ok) {
            return res.status(200).json({
              message: 'multisig treasury address is invalid for this chain',
              result: false,
              data: null,
            })
          }
        }
      }
      updateData.multisig_safe_address = safeAddress
    }

    if (updateData.payout_mode === PAYOUT_MODE.Multisig) {
      const current = await prisma.payout_settings.findFirst({
        where: { id: owned.id, status: 1 },
        select: { chain_id: true, multisig_safe_address: true },
      })
      if (current && !isMultisigSupportedChain(current.chain_id)) {
        return res.status(200).json({
          message: 'Multisig mode is not available for this chain',
          result: false,
          data: null,
        })
      }
      if (current && isEvmMultisigChain(current.chain_id)) {
        const safeAddress = String(
          updateData.multisig_safe_address ?? current.multisig_safe_address ?? ''
        ).trim()
        if (!safeAddress) {
          return res.status(200).json({
            message: 'EVM multisig requires a Safe address',
            result: false,
            data: null,
          })
        }
      }
      // Multisig cannot use hot-wallet auto-send.
      if (updateData.auto_send === 1) {
        return res.status(200).json({
          message: 'Auto-send is only available in EOA mode',
          result: false,
          data: null,
        })
      }
      updateData.auto_send = 2
    }

    if (updateData.auto_send === 1) {
      const current = await prisma.payout_settings.findFirst({
        where: { id: owned.id, status: 1 },
        select: { payout_mode: true },
      })
      const mode = normalizePayoutMode(
        updateData.payout_mode ?? current?.payout_mode ?? PAYOUT_MODE.Eoa
      )
      if (mode !== PAYOUT_MODE.Eoa) {
        return res.status(200).json({
          message: 'Auto-send is only available in EOA mode',
          result: false,
          data: null,
        })
      }
      const storeWallet = await prisma.wallets.findFirst({
        where: { store_id: owned.store_id, status: 1 },
        select: { kind: true },
      })
      if (storeWallet?.kind === 'hardware' || storeWallet?.kind === 'watch_only') {
        return res.status(200).json({
          message: 'Auto-send is unavailable for receive-only wallets',
          result: false,
          data: null,
        })
      }
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(200).json({ message: 'Nothing to update', result: false, data: null })
    }

    await prisma.payout_settings.update({
      data: updateData,
      where: {
        id: owned.id,
        user_id: access.ownerUserId,
        status: 1,
      },
    })

    if (
      updateData.auto_send !== undefined &&
      Number(updateData.auto_send) !== Number(owned.auto_send)
    ) {
      await writeOperationLog({
        storeId: owned.store_id,
        actorUserId: session.userId,
        actorEmail: await resolveActorEmail(session.userId),
        action: AUDIT_ACTION.PAYOUT_AUTO_SEND_TOGGLE,
        category: AUDIT_CATEGORY.PAYOUT,
        resourceType: 'payout_setting',
        resourceId: owned.id,
        summary: `Payout auto-send ${Number(updateData.auto_send) === 1 ? 'enabled' : 'disabled'}`,
        metadata: {
          chainId: owned.chain_id,
          network: owned.network,
          from: owned.auto_send,
          to: updateData.auto_send,
        },
        req,
      })
    }

    return res.status(200).json({ message: '', result: true, data: null })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
