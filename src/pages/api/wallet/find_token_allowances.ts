import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { WEB3 } from '@/packages/web3'
import { findTokenAllowances } from '@/packages/web3/portfolio'
import { assertStoreOwnedByUser, forbidden, rateLimit, requireOwnedWallet } from '@/lib/auth'
import { resolvePaymentAddress } from '@/lib/wallet/resolve-payment-address'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const ownedWallet = await requireOwnedWallet(req, res, req.query.wallet_id)
    if (!ownedWallet) return

    if (
      !(await rateLimit(req, res, {
        scope: 'rl-find_token_allowances',
        limit: 60,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const storeId = Number(req.query.store_id)
    const chainId = Number(req.query.chain_id)
    const network = Number(req.query.network)
    if (!storeId || !chainId || !network) {
      return res.status(200).json({ message: 'Invalid params', result: false, data: null })
    }

    if (!(await assertStoreOwnedByUser(storeId, ownedWallet.userId))) {
      return forbidden(res)
    }

    const resolved = await resolvePaymentAddress({
      storeId,
      userId: ownedWallet.userId,
      walletId: ownedWallet.walletId,
      chainId,
      network,
    })
    if (!resolved) {
      return res.status(200).json({ message: 'No address for this network', result: false, data: null })
    }

    const isMainnet = network === 1
    const chainIds = WEB3.getChainIds(isMainnet, chainId)
    const result = await findTokenAllowances(chainIds, resolved.address)

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        address: resolved.address,
        chainId,
        chainIds,
        ...result,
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
