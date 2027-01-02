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
import { signSafeMultisigProposal } from '@/lib/payout/multisig-safe'
import { chainUsesNativeMultisig, signChainMultisigProposal } from '@/lib/payout/multisig-chain'
import { isEvmMultisigChain, isTronChain } from '@/lib/create2/supported'
import { isEvmAddress } from '@/lib/create2/evm-provider'
import { deliverEmailRules } from '@/lib/email/deliver-rules'
import { EMAIL_RULE_TRIGGER } from '@/packages/constants'
import { resolveSigningKey } from '@/lib/wallet/resolve-signing-key'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { signerAddressChainId } from '@/lib/escrow/chain-capabilities'
import { WEB3 } from '@/packages/web3'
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

    const proposal = await prisma.payout_tx_proposals.findFirst({
      where: { id: proposalId, store_id: access.storeId, status: 1 },
      select: { chain_id: true, network: true },
    })
    if (!proposal) {
      return res.status(200).json({ message: 'Proposal not found', result: false, data: null })
    }
    const evm = isEvmMultisigChain(proposal.chain_id)
    const native = chainUsesNativeMultisig(proposal.chain_id)
    const signerAddress = String(req.body.signer_address || '').trim()
    const signerOk = native
      ? await WEB3.checkAddress(proposal.network === 1, proposal.chain_id as CHAINS, signerAddress)
      : evm
        ? isEvmAddress(signerAddress)
        : isTronChain(proposal.chain_id) && TronWeb.isAddress(signerAddress)
    if (!signerAddress || !signerOk) {
      return res.status(200).json({ message: 'Invalid signer_address', result: false, data: null })
    }

    const address = await prisma.addresses.findFirst({
      where: {
        user_id: access.userId,
        chain_id: signerAddressChainId(proposal.chain_id),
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
      where: { id: address.wallet_id, user_id: access.userId, status: 1 },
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
      ? await signSafeMultisigProposal({
          storeId: access.storeId,
          proposalId,
          signerAddress: address.address,
          privateKey: signing.privateKey,
        })
      : native
        ? await signChainMultisigProposal({
            storeId: access.storeId,
            proposalId,
            signerAddress: address.address,
            privateKey: signing.privateKey,
          })
        : await signTronMultisigProposal({
            storeId: access.storeId,
            proposalId,
            signerAddress: address.address,
            privateKey: signing.privateKey,
          })

    if (!result.ok) {
      return res.status(200).json({ message: result.message, result: false, data: null })
    }

    if (!result.idempotent) {
      await deliverEmailRules({
        storeId: access.storeId,
        trigger: EMAIL_RULE_TRIGGER.PENDING_TX_SIGNATURE,
        vars: {
          ProposalId: result.proposal.id,
          PayoutId: result.proposal.payout_id,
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
