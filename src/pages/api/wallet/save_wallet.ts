import type { NextApiRequest, NextApiResponse } from 'next'
import { WEB3 } from '@/packages/web3'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { GetSecureRandomString } from '@/utils/strings'
import { prisma } from '@/lib/prisma'
import {
  assertStoreOwnedByUser,
  forbidden,
  rateLimit,
  requireAccountPassword,
  requireAuthUserId,
} from '@/lib/auth'
import { encryptSecret } from '@/lib/crypto/secrets'
import { bindPaymentSettingsForAddress } from '@/lib/wallet/bind-payment-settings'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const userId = await requireAuthUserId(req, res, req.body.user_id)
    if (!userId) return

    if (!(await rateLimit(req, res, { scope: 'import-wallet', limit: 20, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    if (
      !(await requireAccountPassword(
        req,
        res,
        userId,
        req.body.account_password || req.body.password,
        'Account password required to import wallet'
      ))
    ) {
      return
    }

    const storeId = Number(req.body.store_id)
    if (!storeId) {
      return res.status(200).json({ message: 'Invalid storeId', result: false, data: null })
    }

    if (!(await assertStoreOwnedByUser(storeId, userId))) {
      return forbidden(res)
    }

    const importWallet = req.body.import_wallet
    if (!importWallet) {
      return res.status(200).json({ message: 'Invalid importWallet', result: false, data: null })
    }

    const walletAccount = await WEB3.generateWallet(importWallet)
    const name = GetSecureRandomString(12)

    const wallet = await prisma.wallets.create({
      data: {
        user_id: userId,
        store_id: storeId,
        name: name,
        mnemonic: encryptSecret(walletAccount.mnemonic),
        kind: 'hd',
        is_backup: 2,
        is_generate: walletAccount.isGenerate ? 1 : 2,
        password: '',
        status: 1,
      },
    })

    if (!walletAccount.account?.length) {
      return res.status(200).json({ message: 'Cannot generate wallet', result: false, data: null })
    }

    // HD-only + bind payment settings (parity with create_wallet).
    for (const account of walletAccount.account) {
      const address = await prisma.addresses.create({
        data: {
          user_id: userId,
          wallet_id: wallet.id,
          address: account.address,
          chain_id: account.chain,
          private_key: '',
          note: account.note ? account.note : '',
          network: account.isMainnet ? 1 : 2,
          status: 1,
        },
      })

      await bindPaymentSettingsForAddress({
        storeId,
        addressId: address.id,
        chainId: address.chain_id,
        network: address.network,
      })
    }

    await writeOperationLog({
      storeId,
      actorUserId: userId,
      actorEmail: await resolveActorEmail(userId),
      action: AUDIT_ACTION.WALLET_IMPORT_MNEMONIC,
      category: AUDIT_CATEGORY.WALLET,
      resourceType: 'wallet',
      resourceId: wallet.id,
      summary: 'Mnemonic wallet imported',
      metadata: { addressCount: walletAccount.account.length },
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        walletId: wallet.id,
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
