import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  rateLimit,
  requireStorePermission,
  STORE_PERMISSION,
} from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import {
  buildCreate2ByNetworkUpdate,
  getOrCreateEscrowSettings,
  normalizeDepositMode,
  normalizePlatformFeeBps,
  serializeEscrowSettings,
  withCreate2ForNetwork,
} from '@/lib/escrow/settings'
import { parseBeneficiaryAllowlist } from '@/lib/escrow/allowlist'
import { DEPOSIT_MODE } from '@/packages/constants'
import { isCreate2Configured } from '@/lib/create2/address'
import { parseCpsNetworkId } from '@/lib/network'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.PUT) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.body.store_id,
      STORE_PERMISSION.ModifyStores,
      req.body.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: `update_escrow_setting:${access.userId}`,
        limit: 60,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const network = parseCpsNetworkId(req.body.network) ?? 1
    const current = await getOrCreateEscrowSettings(access.storeId, access.userId)
    const data: {
      enabled?: number
      deposit_mode?: string
      platform_fee_bps?: number
      platform_address?: string
      allow_payout_before_release?: number
      create2_factory_address?: string
      create2_implementation_address?: string
      create2_treasury_address?: string
      create2_by_network?: string
      beneficiary_allowlist?: string
      require_beneficiary_allowlist?: number
      payouts_paused?: number
      auto_sweep?: number
    } = {}

    if (req.body.enabled !== undefined && req.body.enabled !== null && req.body.enabled !== '') {
      data.enabled = Number(req.body.enabled) === 1 ? 1 : 2
    }

    if (req.body.deposit_mode !== undefined && req.body.deposit_mode !== null) {
      data.deposit_mode = normalizeDepositMode(req.body.deposit_mode)
    }

    if (
      req.body.platform_fee_bps !== undefined &&
      req.body.platform_fee_bps !== null &&
      req.body.platform_fee_bps !== ''
    ) {
      const bps = normalizePlatformFeeBps(req.body.platform_fee_bps)
      if (bps == null) {
        return res.status(200).json({
          message: 'platform_fee_bps must be 0–10000',
          result: false,
          data: null,
        })
      }
      data.platform_fee_bps = bps
    }

    if (req.body.platform_address !== undefined && req.body.platform_address !== null) {
      data.platform_address = String(req.body.platform_address).trim()
    }

    if (
      req.body.allow_payout_before_release !== undefined &&
      req.body.allow_payout_before_release !== null &&
      req.body.allow_payout_before_release !== ''
    ) {
      data.allow_payout_before_release =
        Number(req.body.allow_payout_before_release) === 1 ? 1 : 2
    }

    const touchingCreate2 =
      req.body.create2_factory_address !== undefined ||
      req.body.create2_implementation_address !== undefined ||
      req.body.create2_treasury_address !== undefined
    if (touchingCreate2) {
      Object.assign(
        data,
        buildCreate2ByNetworkUpdate({
          current,
          network,
          factory:
            req.body.create2_factory_address !== undefined &&
            req.body.create2_factory_address !== null
              ? String(req.body.create2_factory_address).trim()
              : undefined,
          implementation:
            req.body.create2_implementation_address !== undefined &&
            req.body.create2_implementation_address !== null
              ? String(req.body.create2_implementation_address).trim()
              : undefined,
          treasury:
            req.body.create2_treasury_address !== undefined &&
            req.body.create2_treasury_address !== null
              ? String(req.body.create2_treasury_address).trim()
              : undefined,
        })
      )
    }

    if (req.body.beneficiary_allowlist !== undefined && req.body.beneficiary_allowlist !== null) {
      let list: string[] = []
      if (Array.isArray(req.body.beneficiary_allowlist)) {
        list = req.body.beneficiary_allowlist.map((s: unknown) => String(s || '').trim()).filter(Boolean)
      } else if (typeof req.body.beneficiary_allowlist === 'string') {
        const raw = req.body.beneficiary_allowlist.trim()
        if (raw.startsWith('[')) {
          list = parseBeneficiaryAllowlist(raw)
        } else {
          list = raw
            .split(',')
            .map((s: string) => s.trim())
            .filter(Boolean)
        }
      }
      data.beneficiary_allowlist = JSON.stringify(list)
    }

    if (
      req.body.require_beneficiary_allowlist !== undefined &&
      req.body.require_beneficiary_allowlist !== null &&
      req.body.require_beneficiary_allowlist !== ''
    ) {
      data.require_beneficiary_allowlist =
        Number(req.body.require_beneficiary_allowlist) === 1 ? 1 : 2
    }

    if (
      req.body.payouts_paused !== undefined &&
      req.body.payouts_paused !== null &&
      req.body.payouts_paused !== ''
    ) {
      data.payouts_paused = Number(req.body.payouts_paused) === 1 ? 1 : 2
    }

    if (
      req.body.auto_sweep !== undefined &&
      req.body.auto_sweep !== null &&
      req.body.auto_sweep !== ''
    ) {
      data.auto_sweep = Number(req.body.auto_sweep) === 1 ? 1 : 2
    }

    if (data.deposit_mode === DEPOSIT_MODE.Create2) {
      const merged = withCreate2ForNetwork({ ...current, ...data } as typeof current, network)
      if (!isCreate2Configured(merged)) {
        return res.status(200).json({
          message:
            'CREATE2 mode requires factory, implementation, and treasury addresses for this network',
          result: false,
          data: null,
        })
      }
    }

    const updated = await prisma.escrow_settings.update({
      where: { id: current.id },
      data,
    })
    const scoped = withCreate2ForNetwork(updated as typeof current, network)

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        ...serializeEscrowSettings(updated as typeof current, network),
        create2Configured: isCreate2Configured(scoped),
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
