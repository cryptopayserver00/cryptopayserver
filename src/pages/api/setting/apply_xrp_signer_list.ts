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
import { parseCpsNetworkId } from '@/lib/network'
import { applyXrpSignerList } from '@/lib/payout/xrp-signer-list'
import { loadStorePaymentWallet } from '@/lib/payout/store-payment-wallet'
import { CHAINS } from '@/packages/constants/blockchain/chain'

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
        scope: `apply_xrp_signer_list:${access.storeId}`,
        limit: 10,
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
        'Account password required to apply the XRP SignerList'
      ))
    ) {
      return
    }

    const network = parseCpsNetworkId(req.body.network) ?? 1
    const loaded = await loadStorePaymentWallet({
      userId: access.userId,
      storeId: access.storeId,
      chainId: CHAINS.XRP,
      network,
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

    const result = await applyXrpSignerList({
      userId: access.userId,
      storeId: access.storeId,
      network,
    })
    if (!result.ok) {
      return res.status(200).json({ message: result.message, result: false, data: null })
    }
    return res.status(200).json({
      message: '',
      result: true,
      data: { hash: result.hash, account: result.account },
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
