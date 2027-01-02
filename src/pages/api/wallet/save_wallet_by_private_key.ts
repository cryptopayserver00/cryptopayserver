import type { NextApiRequest, NextApiResponse } from 'next'
import { WEB3 } from '@/packages/web3'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { GetSecureRandomString } from '@/utils/strings'
import { CHAINS, ETHEREUM_CATEGORY_CHAINS } from '@/packages/constants/blockchain'
import { prisma } from '@/lib/prisma'
import {
  assertStoreOwnedByUser,
  forbidden,
  rateLimit,
  requireAccountPassword,
  requireAuth,
} from '@/lib/auth'
import { encryptSecret } from '@/lib/crypto/secrets'
import { normalizePrivateKeyInput, validateImportPrivateKey } from '@/utils/verify'
import { bindPaymentSettingsForAddress } from '@/lib/wallet/bind-payment-settings'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const session = await requireAuth(req, res)
    if (!session) return

    if (!(await rateLimit(req, res, { scope: 'import-pk', limit: 20, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    if (
      !(await requireAccountPassword(
        req,
        res,
        session.userId,
        req.body.account_password || req.body.password,
        'Account password required to import private key'
      ))
    ) {
      return
    }

    const storeId = Number(req.body.store_id)
    if (!storeId) {
      return res.status(200).json({ message: 'Invalid storeId', result: false, data: null })
    }
    if (!(await assertStoreOwnedByUser(storeId, session.userId))) {
      return forbidden(res)
    }

    const chainId = Number(req.body.chain_id)
    if (!chainId) {
      return res.status(200).json({ message: 'Invalid chainId', result: false, data: null })
    }

    const network = Number(req.body.network)
    if (!network) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    const privateKey = normalizePrivateKeyInput(String(req.body.private_key || ''))
    const validationError = validateImportPrivateKey(chainId, privateKey)
    if (validationError) {
      return res.status(200).json({ message: validationError, result: false, data: null })
    }

    let accounts
    try {
      accounts = await WEB3.createAccountByPrivateKey(network === 1, chainId, privateKey)
    } catch (e) {
      console.error(e)
      return res.status(200).json({
        message: 'Invalid private key for the selected chain',
        result: false,
        data: null,
      })
    }

    if (!accounts || accounts.length === 0) {
      return res.status(200).json({
        message: 'Cannot import wallet for this chain with the provided key',
        result: false,
        data: null,
      })
    }

    // Imported-key wallets have no mnemonic — private keys must stay encrypted in DB.
    const wallet = await prisma.wallets.create({
      data: {
        user_id: session.userId,
        store_id: storeId,
        name: GetSecureRandomString(12),
        mnemonic: '',
        kind: 'imported_pk',
        password: '',
        is_backup: 1,
        is_generate: 2,
        status: 1,
      },
    })

    const dbChainId = ETHEREUM_CATEGORY_CHAINS.includes(chainId as CHAINS)
      ? CHAINS.ETHEREUM
      : chainId

    for (const account of accounts) {
      // Skip opposite-network rows if a chain helper returns both (defensive).
      if (Boolean(account.isMainnet) !== (network === 1)) continue

      const address = await prisma.addresses.create({
        data: {
          user_id: session.userId,
          wallet_id: wallet.id,
          address: account.address,
          chain_id: dbChainId,
          private_key: account.privateKey ? encryptSecret(account.privateKey) : encryptSecret(privateKey),
          note: account.note ? account.note : '',
          network,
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
      actorUserId: session.userId,
      actorEmail: await resolveActorEmail(session.userId),
      action: AUDIT_ACTION.WALLET_IMPORT_PRIVATE_KEY,
      category: AUDIT_CATEGORY.WALLET,
      resourceType: 'wallet',
      resourceId: wallet.id,
      summary: `Private key wallet imported for chain ${chainId}`,
      metadata: { chainId, network },
      req,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: { walletId: wallet.id },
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
