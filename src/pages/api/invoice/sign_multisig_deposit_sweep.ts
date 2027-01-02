import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  forbidden,
  getStoreAccess,
  rateLimit,
  requireAccountPassword,
  requireAuth,
  requireWalletPasswordIfSet,
  STORE_PERMISSION,
  storeAccessHasPermission,
} from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { signMultisigDepositSweepProposal } from '@/lib/escrow/multisig-sweep-tron'
import { signSafeMultisigDepositSweepProposal } from '@/lib/escrow/multisig-sweep-safe'
import { isEvmCreate2Chain } from '@/lib/create2/supported'
import { isEvmAddress } from '@/lib/create2/evm-provider'
import { deliverEmailRules } from '@/lib/email/deliver-rules'
import { resolveSigningKey } from '@/lib/wallet/resolve-signing-key'
import { EMAIL_RULE_TRIGGER } from '@/packages/constants'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { TronWeb } from 'tronweb'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const auth = await requireAuth(req, res)
    if (!auth) return

    const storeId = Number(req.body.store_id)
    if (!storeId) {
      return res.status(200).json({ message: 'Invalid store_id', result: false, data: null })
    }

    const access = await getStoreAccess(storeId, auth.userId)
    if (
      !access ||
      (!storeAccessHasPermission(access, STORE_PERMISSION.ModifyInvoices) &&
        !storeAccessHasPermission(access, STORE_PERMISSION.ManagePayouts))
    ) {
      return forbidden(res, 'Insufficient store permission')
    }

    if (
      !(await rateLimit(req, res, {
        scope: `sign_multisig_deposit_sweep:${storeId}`,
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
        auth.userId,
        req.body.account_password || req.body.password,
        'Account password required to sign CREATE2 multisig sweep'
      ))
    ) {
      return
    }

    const proposal = await prisma.deposit_sweep_proposals.findFirst({
      where: { id: proposalId, store_id: storeId, status: 1 },
      select: { chain_id: true },
    })
    if (!proposal) {
      return res.status(200).json({ message: 'Proposal not found', result: false, data: null })
    }
    const evm = isEvmCreate2Chain(proposal.chain_id)
    const signerAddress = String(req.body.signer_address || '').trim()
    if (!signerAddress || (evm ? !isEvmAddress(signerAddress) : !TronWeb.isAddress(signerAddress))) {
      return res.status(200).json({ message: 'Invalid signer_address', result: false, data: null })
    }

    const address = await prisma.addresses.findFirst({
      where: {
        user_id: auth.userId,
        chain_id: evm ? CHAINS.ETHEREUM : CHAINS.TRON,
        address: signerAddress,
        status: 1,
      },
      select: {
        id: true,
        wallet_id: true,
        private_key: true,
        address: true,
        note: true,
        chain_id: true,
        network: true,
      },
    })
    if (!address) {
      return res.status(200).json({
        message: 'Signer address not found in your wallets',
        result: false,
        data: null,
      })
    }

    const wallet = await prisma.wallets.findFirst({
      where: { id: address.wallet_id, user_id: auth.userId, status: 1 },
      select: { id: true, password: true, mnemonic: true },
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

    const result = evm
      ? await signSafeMultisigDepositSweepProposal({
          storeId,
          proposalId,
          signerAddress: address.address,
          privateKey: signing.privateKey,
        })
      : await signMultisigDepositSweepProposal({
          storeId,
          proposalId,
          signerAddress: address.address,
          privateKey: signing.privateKey,
        })

    if (!result.ok) {
      return res.status(200).json({ message: result.message, result: false, data: null })
    }

    if (!result.idempotent) {
      await deliverEmailRules({
        storeId,
        trigger: EMAIL_RULE_TRIGGER.PENDING_TX_SIGNATURE,
        vars: {
          ProposalId: result.proposal.id,
          Status: result.proposal.proposal_status,
          SignatureCount: result.signatures.length,
          Threshold: result.proposal.threshold,
          SignerAddress: signerAddress,
        },
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        proposalId: result.proposal.id,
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
