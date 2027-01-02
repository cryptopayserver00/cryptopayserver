import type { NextApiRequest, NextApiResponse } from 'next'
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
import { bindPaymentSettingsForAddress } from '@/lib/wallet/bind-payment-settings'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'
import { WALLET_KIND, normalizeHardwareVendor } from '@/lib/wallet/kinds'
import { hardwareMetaJson, validateHardwareAccounts } from '@/lib/wallet/hardware'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const userId = await requireAuthUserId(req, res, req.body.user_id)
    if (!userId) return

    if (
      !(await rateLimit(req, res, {
        scope: 'import-hardware-wallet',
        limit: 20,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    if (
      !(await requireAccountPassword(
        req,
        res,
        userId,
        req.body.account_password || req.body.password,
        'Account password required to import hardware wallet'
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

    const vendor = normalizeHardwareVendor(req.body.vendor)
    if (!vendor) {
      return res.status(200).json({
        message: 'Choose Ledger or Trezor',
        result: false,
        data: null,
      })
    }

    const existing = await prisma.wallets.findFirst({
      where: { store_id: storeId, user_id: userId, status: 1 },
      select: { id: true },
    })
    if (existing) {
      return res.status(200).json({
        message: 'This store already has a wallet',
        result: false,
        data: null,
      })
    }

    let accounts
    try {
      accounts = validateHardwareAccounts(req.body.accounts)
    } catch (e) {
      return res.status(200).json({
        message: e instanceof Error ? e.message : 'Invalid hardware wallet accounts',
        result: false,
        data: null,
      })
    }

    const wallet = await prisma.wallets.create({
      data: {
        user_id: userId,
        store_id: storeId,
        name: GetSecureRandomString(12),
        mnemonic: '',
        kind: WALLET_KIND.Hardware,
        hardware_vendor: vendor,
        hardware_meta: hardwareMetaJson({ vendor, accounts }),
        password: '',
        is_backup: 1,
        is_generate: 2,
        status: 1,
      },
    })

    for (const account of accounts) {
      const address = await prisma.addresses.create({
        data: {
          user_id: userId,
          wallet_id: wallet.id,
          address: account.address,
          chain_id: account.chainId,
          private_key: '',
          note: account.note,
          network: account.network,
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
      action: AUDIT_ACTION.WALLET_IMPORT_HARDWARE,
      category: AUDIT_CATEGORY.WALLET,
      resourceType: 'wallet',
      resourceId: wallet.id,
      summary: `${vendor} hardware wallet imported for receive-only Bitcoin and Ethereum`,
      metadata: { vendor, addressCount: accounts.length, receiveOnly: true },
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: { walletId: wallet.id, kind: WALLET_KIND.Hardware, receiveOnly: true },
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
