import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import {
  buildCreate2DeployPlan,
  buildCreate2FundingStatus,
} from '@/lib/create2/deploy-plan'
import { loadStoreTronDeployWalletMeta } from '@/lib/create2/store-tron-wallet'
import { getOrCreateEscrowSettings, serializeEscrowSettings } from '@/lib/escrow/settings'
import { isCreate2Configured } from '@/lib/create2/address'
import { TRON } from '@/packages/web3/chain/tron'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.query.store_id,
      STORE_PERMISSION.ModifyStores,
      req.query.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: `preview_create2_deploy:${access.userId}`,
        limit: 60,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const network = Number(req.query.network)
    if (network !== 1 && network !== 2) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    const loaded = await loadStoreTronDeployWalletMeta({
      userId: access.userId,
      storeId: access.storeId,
      network,
    })
    if (!loaded.ok) {
      return res.status(200).json({ message: loaded.message, result: false, data: null })
    }

    const treasuryOverride = String(req.query.treasury_address || '').trim()
    let funding
    try {
      const trxBalance = await TRON.getTRXBalance(network === 1, loaded.wallet.address)
      funding = buildCreate2FundingStatus(trxBalance)
    } catch (e) {
      console.error(e)
      funding = buildCreate2FundingStatus(0)
      funding.warning =
        'Could not read deployer TRX balance. Make sure the address has enough TRX/energy before confirming.'
      funding.sufficient = false
    }

    const plan = buildCreate2DeployPlan({
      network,
      deployerAddress: loaded.wallet.address,
      treasuryAddress: treasuryOverride || loaded.wallet.address,
      funding,
    })

    const settings = await getOrCreateEscrowSettings(access.storeId, access.userId)

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        plan,
        funding,
        walletId: loaded.wallet.walletId,
        hasWalletPassword: loaded.wallet.hasWalletPassword,
        currentSettings: serializeEscrowSettings(settings),
        alreadyConfigured: isCreate2Configured(settings),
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
