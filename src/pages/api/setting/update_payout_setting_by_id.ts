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
import { PAYOUT_MODE } from '@/packages/constants'
import { CHAINS } from '@/packages/constants/blockchain/chain'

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
      select: { id: true, store_id: true },
    })
    if (!owned) {
      return forbidden(res)
    }

    const access = await getStoreAccess(owned.store_id, session.userId)
    if (!access || !storeAccessHasPermission(access, STORE_PERMISSION.ModifyStores)) {
      return forbidden(res, 'Insufficient store permission')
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

    if (updateData.payout_mode === PAYOUT_MODE.Multisig) {
      const current = await prisma.payout_settings.findFirst({
        where: { id: owned.id, status: 1 },
        select: { chain_id: true },
      })
      if (current && Number(current.chain_id) !== CHAINS.TRON) {
        return res.status(200).json({
          message: 'Multisig mode is currently supported for Tron only',
          result: false,
          data: null,
        })
      }
    }

    await prisma.payout_settings.update({
      data: updateData,
      where: {
        id: owned.id,
        user_id: access.ownerUserId,
        status: 1,
      },
    })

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
