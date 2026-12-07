import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { WEB3 } from '@/packages/web3'
import { revokeTokenAllowance } from '@/packages/web3/portfolio'
import { CHAINS, ETHEREUM_CATEGORY_CHAINS } from '@/packages/constants/blockchain'
import { prisma } from '@/lib/prisma'
import {
  assertStoreOwnedByUser,
  assertWalletOwnedByUser,
  forbidden,
  rateLimit,
  requireAccountPassword,
  requireAuthUserId,
  requireWalletPasswordIfSet,
} from '@/lib/auth'
import { createStoreNotification } from '@/lib/notifications/notify'
import { NOTIFICATION_SETTING_ID, NOTIFICATION_TYPE } from '@/packages/constants'
import { resolvePaymentAddress } from '@/lib/wallet/resolve-payment-address'
import { resolveSigningKey } from '@/lib/wallet/resolve-signing-key'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const userId = await requireAuthUserId(req, res, req.body.user_id)
    if (!userId) return

    if (!(await rateLimit(req, res, { scope: 'revoke-allowance', limit: 20, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const walletId = Number(req.body.wallet_id)
    const storeId = Number(req.body.store_id)
    const chainId = Number(req.body.chain_id)
    const network = Number(req.body.network)
    const tokenAddress = String(req.body.token_address || '').trim()
    const spender = String(req.body.spender || '').trim()

    if (!walletId || !storeId || !chainId || !network || !tokenAddress || !spender) {
      return res.status(200).json({ message: 'Invalid params', result: false, data: null })
    }

    if (!(await assertWalletOwnedByUser(walletId, userId))) {
      return forbidden(res)
    }
    if (!(await assertStoreOwnedByUser(storeId, userId))) {
      return forbidden(res)
    }

    if (!ETHEREUM_CATEGORY_CHAINS.includes(chainId as CHAINS)) {
      return res.status(200).json({
        message: 'Revoke is only supported on EVM networks',
        result: false,
        data: null,
      })
    }

    const resolved = await resolvePaymentAddress({
      storeId,
      userId,
      walletId,
      chainId,
      network,
    })
    if (!resolved) {
      return res.status(200).json({ message: 'No address for this network', result: false, data: null })
    }

    const address = await prisma.addresses.findFirst({
      where: {
        chain_id: resolved.dbChainId,
        network,
        address: resolved.address,
        wallet_id: walletId,
        user_id: userId,
        status: 1,
      },
      select: {
        id: true,
        wallet_id: true,
        private_key: true,
        address: true,
        network: true,
        note: true,
        chain_id: true,
      },
    })
    if (!address) {
      return res.status(200).json({ message: 'Cannot find address', result: false, data: null })
    }

    const wallet = await prisma.wallets.findFirst({
      where: { id: walletId, user_id: userId, status: 1 },
      select: { id: true, password: true, store_id: true, mnemonic: true },
    })
    if (!wallet) {
      return res.status(200).json({ message: 'Cannot find wallet', result: false, data: null })
    }

    if (
      !(await requireAccountPassword(
        req,
        res,
        userId,
        req.body.account_password || req.body.password,
        'Account password required to revoke allowance'
      ))
    ) {
      return
    }
    if (!(await requireWalletPasswordIfSet(req, res, wallet, req.body.wallet_password))) {
      return
    }

    let signing
    try {
      signing = await resolveSigningKey({ address, wallet })
    } catch (e) {
      console.error(e)
      return res.status(200).json({
        message: e instanceof Error ? e.message : 'Failed to resolve signing key',
        result: false,
        data: null,
      })
    }

    const isMainnet = network === 1
    const chainIds = WEB3.getChainIds(isMainnet, chainId)
    const hash = await revokeTokenAllowance({
      chainIds,
      privateKey: signing.privateKey,
      owner: address.address,
      tokenAddress,
      spender,
    })

    if (!hash) {
      return res.status(200).json({ message: 'Revoke failed', result: false, data: null })
    }

    await createStoreNotification({
      userId,
      storeId: wallet.store_id,
      network,
      settingId: NOTIFICATION_SETTING_ID.WALLET_TRANSACTIONS,
      label: NOTIFICATION_TYPE.Transaction,
      message: `Token allowance revoked: ${hash}`,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: { hash },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: e instanceof Error ? e.message : 'Internal server error',
      result: false,
      data: null,
    })
  }
}
