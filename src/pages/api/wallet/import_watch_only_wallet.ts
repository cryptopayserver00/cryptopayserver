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
import { WALLET_KIND } from '@/lib/wallet/kinds'
import {
  normalizeWatchOnlyMode,
  resolveWatchOnlyAccounts,
  watchOnlyMetaJson,
} from '@/lib/wallet/watch-only'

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
        scope: 'import-watch-only-wallet',
        limit: 30,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const preview = req.body.preview === true || String(req.body.preview || '') === '1'
    if (!preview) {
      if (
        !(await requireAccountPassword(
          req,
          res,
          userId,
          req.body.account_password || req.body.password,
          'Account password required to import watch-only wallet'
        ))
      ) {
        return
      }
    }

    const storeId = Number(req.body.store_id)
    if (!storeId) {
      return res.status(200).json({ message: 'Invalid storeId', result: false, data: null })
    }

    if (!(await assertStoreOwnedByUser(storeId, userId))) {
      return forbidden(res)
    }

    if (!preview) {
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
    }

    const mode = normalizeWatchOnlyMode(req.body.mode)
    const network = Number(req.body.network) === 2 ? 2 : 1

    let accounts
    try {
      accounts = await resolveWatchOnlyAccounts({
        mode,
        network,
        entries: req.body.entries,
      })
    } catch (e) {
      return res.status(200).json({
        message: e instanceof Error ? e.message : 'Invalid watch-only wallet data',
        result: false,
        data: null,
      })
    }

    if (preview) {
      return res.status(200).json({
        message: '',
        result: true,
        data: {
          mode,
          network,
          accounts: accounts.map((account) => ({
            chainId: account.chainId,
            network: account.network,
            note: account.note,
            address: account.address,
          })),
        },
      })
    }

    const wallet = await prisma.wallets.create({
      data: {
        user_id: userId,
        store_id: storeId,
        name: GetSecureRandomString(12),
        mnemonic: '',
        kind: WALLET_KIND.WatchOnly,
        hardware_vendor: '',
        hardware_meta: watchOnlyMetaJson({ mode, network, accounts }),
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
      action: AUDIT_ACTION.WALLET_IMPORT_WATCH_ONLY,
      category: AUDIT_CATEGORY.WALLET,
      resourceType: 'wallet',
      resourceId: wallet.id,
      summary: `Watch-only wallet imported in ${mode} mode`,
      metadata: { mode, network, addressCount: accounts.length, receiveOnly: true },
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: { walletId: wallet.id, kind: WALLET_KIND.WatchOnly, receiveOnly: true },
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
