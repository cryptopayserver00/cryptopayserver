import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { CHAINS } from '@/packages/constants/blockchain'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireStorePermission, STORE_PERMISSION, storeAccessHasPermission } from '@/lib/auth'
import { serializePayoutSetting } from '@/lib/payout/settings'
import { PAYOUT_MODE } from '@/packages/constants'

function chainIdsForNetwork(network: number): number[] {
  const all = Object.values(CHAINS).filter((value): value is number => typeof value === 'number')
  // Arbitrum Nova has no public testnet adapter — never seed a testnet payout row for it.
  if (network === 2) {
    return all.filter((id) => id !== CHAINS.ARBITRUMNOVA)
  }
  return all
}

async function seedNetworkRows(params: {
  userId: number
  storeId: number
  network: number
}) {
  const existing = await prisma.payout_settings.findMany({
    where: {
      store_id: params.storeId,
      user_id: params.userId,
      network: params.network,
      status: 1,
    },
    select: { chain_id: true },
  })
  const have = new Set(existing.map((row) => Number(row.chain_id)))
  const missing = chainIdsForNetwork(params.network).filter((id) => !have.has(id))
  if (missing.length === 0) return

  await prisma.payout_settings.createMany({
    data: missing.map((chainId) => ({
      user_id: params.userId,
      store_id: params.storeId,
      chain_id: chainId,
      network: params.network,
      show_approve_payout_process: 2,
      interval: 60,
      fee_block_target: 1,
      threshold: 0,
      payout_mode: PAYOUT_MODE.Eoa,
      multisig_permission_id: 2,
      multisig_threshold: 2,
      multisig_signers: '[]',
      auto_send: 2,
      status: 1,
    })),
  })
}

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
      STORE_PERMISSION.ViewStores,
      req.query.user_id
    )
    if (!access) return

    if (!(await rateLimit(req, res, { scope: 'rl-find_payout_setting', limit: 120, windowMs: 15 * 60 * 1000 }))) {
      return
    }
    const { userId, storeId } = access

    const network = Number(req.query.network)
    if (network !== 1 && network !== 2) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    let payout_setting = await prisma.payout_settings.findMany({
      where: {
        store_id: storeId,
        user_id: userId,
        network,
        status: 1,
      },
      orderBy: { chain_id: 'asc' },
    })

    // Mainnet may already exist while testnet has never been seeded — create only the
    // missing network rows instead of returning the other network's settings.
    if (
      payout_setting.length === 0 ||
      payout_setting.length < chainIdsForNetwork(network).length
    ) {
      if (!storeAccessHasPermission(access, STORE_PERMISSION.ModifyStores)) {
        return res.status(200).json({
          message: '',
          result: true,
          data: payout_setting.map((item) => serializePayoutSetting(item)),
        })
      }
      await seedNetworkRows({ userId, storeId, network })
      payout_setting = await prisma.payout_settings.findMany({
        where: {
          store_id: storeId,
          user_id: userId,
          network,
          status: 1,
        },
        orderBy: { chain_id: 'asc' },
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: payout_setting.map((item) => serializePayoutSetting(item)),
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
