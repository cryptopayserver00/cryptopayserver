import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import {
  getOrCreateEscrowSettings,
  serializeEscrowSettings,
  withCreate2ForChain,
} from '@/lib/escrow/settings'
import { isCreate2Configured } from '@/lib/create2/address'
import { parseCpsNetworkId } from '@/lib/network'
import { listReceiptPublicKeys } from '@/lib/escrow/decision'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { isCreate2FactoryChain, isCreate2SupportedChain } from '@/lib/create2/supported'
import { depositSchemeForChain } from '@/lib/escrow/chain-capabilities'
import { loadStoreChainWallet } from '@/lib/deposit/store-chain-wallet'
import { canDeriveHdInvoiceFromMeta } from '@/lib/deposit/hd-xpub'
import { WALLET_KIND } from '@/lib/wallet/kinds'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.query.store_id,
      STORE_PERMISSION.ViewStores,
      req.query.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: 'rl-find_escrow_setting',
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const network = parseCpsNetworkId(req.query.network) ?? 1
    const chainId = Number(req.query.chain_id || CHAINS.TRON)
    if (!isCreate2SupportedChain(chainId)) {
      return res.status(200).json({
        message: 'Per-invoice deposit settings are not available for this chain',
        result: false,
        data: null,
      })
    }
    const settings = await getOrCreateEscrowSettings(access.storeId, access.userId)
    const scoped = withCreate2ForChain(settings, chainId, network)
    const receiptKeys = await listReceiptPublicKeys(access.storeId)
    const scheme = depositSchemeForChain(chainId)
    let create2Configured = isCreate2Configured(scoped)
    if (scheme === 'hd' || scheme === 'xrp_tag') {
      const loaded = await loadStoreChainWallet({
        userId: access.userId,
        storeId: access.storeId,
        network,
        chainId,
      })
      if (!loaded.ok) {
        create2Configured = false
      } else if (scheme === 'xrp_tag') {
        create2Configured = true
      } else {
        create2Configured =
          (loaded.wallet.kind === WALLET_KIND.Hd && Boolean(loaded.wallet.mnemonic)) ||
          canDeriveHdInvoiceFromMeta({
            kind: loaded.wallet.kind,
            hardwareMeta: loaded.wallet.hardwareMeta,
            chainId,
            network,
            note: loaded.wallet.note,
          })
      }
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        ...serializeEscrowSettings(settings, network, chainId),
        create2Configured,
        depositScheme: scheme,
        needsFactoryDeploy: isCreate2FactoryChain(chainId),
        receiptKeyId: receiptKeys.find((key) => key.active)?.keyId ?? null,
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
