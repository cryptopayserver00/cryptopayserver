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
import { signTronMultisigProposal } from '@/lib/payout/multisig-tron'
import { decryptAndUpgrade } from '@/lib/crypto/secrets'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { TronWeb } from 'tronweb'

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
        scope: `sign_multisig_payout:${access.userId}`,
        limit: 30,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const proposalId = Number(req.body.proposal_id)
    if (!proposalId) {
      return res.status(200).json({ message: 'Invalid proposal_id', result: false, data: null })
    }

    if (
      !(await requireAccountPassword(
        req,
        res,
        access.userId,
        req.body.account_password || req.body.password,
        'Account password required to sign multisig payout'
      ))
    ) {
      return
    }

    const signerAddress = String(req.body.signer_address || '').trim()
    if (!signerAddress || !TronWeb.isAddress(signerAddress)) {
      return res.status(200).json({ message: 'Invalid signer_address', result: false, data: null })
    }

    const address = await prisma.addresses.findFirst({
      where: {
        user_id: access.userId,
        chain_id: CHAINS.TRON,
        address: signerAddress,
        status: 1,
      },
      select: { id: true, wallet_id: true, private_key: true, address: true },
    })
    if (!address) {
      return res.status(200).json({
        message: 'Signer address not found in your wallets',
        result: false,
        data: null,
      })
    }

    const wallet = await prisma.wallets.findFirst({
      where: { id: address.wallet_id, user_id: access.userId, status: 1 },
      select: { id: true, password: true },
    })
    if (!wallet) {
      return res.status(200).json({ message: 'Wallet not found', result: false, data: null })
    }
    if (!String(req.body.wallet_password || '').trim()) {
      return res.status(200).json({
        message: 'Wallet password required',
        result: false,
        data: { walletId: wallet.id, needsWalletPassword: true },
      })
    }
    if (!(await requireWalletPasswordIfSet(req, res, wallet, req.body.wallet_password))) {
      return
    }

    const unlocked = decryptAndUpgrade(address.private_key)
    if (unlocked.upgraded) {
      await prisma.addresses.update({
        where: { id: address.id },
        data: { private_key: unlocked.upgraded },
      })
    }

    const result = await signTronMultisigProposal({
      storeId: access.storeId,
      proposalId,
      signerAddress: address.address,
      privateKey: unlocked.plaintext,
    })

    if (!result.ok) {
      return res.status(200).json({ message: result.message, result: false, data: null })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: result.proposal.id,
        proposalStatus: result.proposal.proposal_status,
        signatureCount: result.signatures.length,
        threshold: result.proposal.threshold,
        idempotent: result.idempotent,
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
