import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { CHAINS, ETHEREUM_CATEGORY_CHAINS } from '@/packages/constants/blockchain'
import { prisma } from '@/lib/prisma'
import {
  assertWalletOwnedByUser,
  forbidden,
  rateLimit,
  requireAccountPassword,
  requireAuth,
  requireWalletPasswordIfSet,
} from '@/lib/auth'
import { resolveSigningKey } from '@/lib/wallet/resolve-signing-key'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    // POST only — wallet password must not appear in query strings.
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const session = await requireAuth(req, res)
    if (!session) return

    if (!(await rateLimit(req, res, { scope: 'export-pk', limit: 20, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    let chainId = Number(req.body.chain_id)
    if (!chainId) {
      return res.status(200).json({ message: 'Invalid chainId', result: false, data: null })
    }

    const network = Number(req.body.network)
    if (!network) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    const walletId = Number(req.body.wallet_id)
    if (!walletId) {
      return res.status(200).json({ message: 'Invalid walletId', result: false, data: null })
    }

    if (!(await assertWalletOwnedByUser(walletId, session.userId))) {
      return forbidden(res)
    }

    const wallet = await prisma.wallets.findFirst({
      where: { id: walletId, user_id: session.userId, status: 1 },
      select: { id: true, password: true, mnemonic: true, store_id: true, kind: true },
    })
    if (!wallet) {
      return forbidden(res)
    }
    if (wallet.kind === 'hardware' || wallet.kind === 'watch_only') {
      return res.status(200).json({
        message: 'Receive-only wallets do not store private keys in CryptoPayServer',
        result: false,
        data: null,
      })
    }
    if (
      !(await requireAccountPassword(
        req,
        res,
        session.userId,
        req.body.account_password || req.body.password,
        'Account password required to export keys'
      ))
    ) {
      return
    }

    if (!(await requireWalletPasswordIfSet(req, res, wallet, req.body.wallet_password))) {
      return
    }

    if (ETHEREUM_CATEGORY_CHAINS.includes(chainId)) {
      chainId = CHAINS.ETHEREUM
    }

    const addresses = await prisma.addresses.findMany({
      where: {
        wallet_id: walletId,
        user_id: session.userId,
        chain_id: chainId,
        network: network,
        status: 1,
      },
      select: {
        id: true,
        address: true,
        private_key: true,
        note: true,
        chain_id: true,
        network: true,
        wallet_id: true,
      },
    })

    const data = []
    for (const item of addresses) {
      try {
        const signing = await resolveSigningKey({
          address: item,
          wallet,
          // Export should not wipe keys as a side effect of browsing; still OK to clear on HD.
          clearStoredPrivateKey: true,
        })
        data.push({
          address: item.address,
          privateKey: signing.privateKey,
          source: signing.source,
        })
      } catch (e) {
        console.error(e)
        return res.status(200).json({
          message: e instanceof Error ? e.message : 'Failed to resolve private key',
          result: false,
          data: null,
        })
      }
    }

    await writeOperationLog({
      storeId: wallet.store_id,
      actorUserId: session.userId,
      actorEmail: await resolveActorEmail(session.userId),
      action: AUDIT_ACTION.WALLET_PRIVATE_KEY_EXPORT,
      category: AUDIT_CATEGORY.WALLET,
      resourceType: 'wallet',
      resourceId: wallet.id,
      summary: `Private key exported for chain ${chainId} / network ${network}`,
      metadata: { chainId, network, addressCount: data.length },
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data,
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
