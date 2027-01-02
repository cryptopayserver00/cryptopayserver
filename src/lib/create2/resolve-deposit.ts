import { BLOCKSCAN } from '@/packages/web3/block_scan'
import { WEB3 } from '@/packages/web3'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { DEPOSIT_MODE } from '@/packages/constants'
import {
  buildDepositSalt,
  isCreate2Configured,
  predictCreate2DepositAddress,
} from '@/lib/create2/address'
import { isCreate2FactoryChain, isCreate2SupportedChain } from '@/lib/create2/supported'
import { depositSchemeForChain } from '@/lib/escrow/chain-capabilities'
import { withCreate2ForChain, type EscrowSettingsRow } from '@/lib/escrow/settings'
import { resolveHdInvoiceDeposit } from '@/lib/deposit/hd-invoice'
import { resolveXrpInvoiceDeposit } from '@/lib/deposit/xrp-invoice'
import type { CpsNetworkId } from '@/lib/network'

export type FixedDepositSource = {
  address: string
}

export type ResolvedDeposit = {
  depositMode: string
  destinationAddress: string
  destinationTag: number | null
  depositSalt: string | null
  depositFactory: string | null
  depositDeployed: number
  /** true when create2 was requested but fell back to fixed */
  fellBackToFixed: boolean
  fallbackReason?: string
}

async function registerWatchAddress(params: {
  storeId: number
  orderId: number
  chainId: number
  network: number
  address: string
}) {
  const chainIds = WEB3.getChainIds(params.network === 1, params.chainId as CHAINS)
  const [registered] = await BLOCKSCAN.bulkStoreUserWallet([
    {
      address: params.address,
      chain_id: Number(chainIds),
      account_ref: BLOCKSCAN.cpsCreate2AccountRef(params.storeId, params.orderId),
    },
  ])
  if (!registered) {
    console.warn(
      '[deposit] Blockscan registration failed; invoice will still use the derived address',
      params.address
    )
  }
}

/**
 * Choose invoice destination: per-invoice deposit when configured, otherwise the store fixed address.
 * CREATE2 covers Tron/EVM. Other chains use HD addresses or XRP destination tags.
 */
export async function resolveInvoiceDepositAddress(params: {
  userId: number
  storeId: number
  orderId: number
  chainId: number
  network: number
  escrowSettings: EscrowSettingsRow
  fixedAddress: FixedDepositSource
}): Promise<ResolvedDeposit> {
  const mode = String(params.escrowSettings.deposit_mode || DEPOSIT_MODE.Fixed).toLowerCase()
  const network = (params.network === 1 ? 1 : 2) as CpsNetworkId
  const create2 = withCreate2ForChain(params.escrowSettings, params.chainId, network)
  const fixed: ResolvedDeposit = {
    depositMode: DEPOSIT_MODE.Fixed,
    destinationAddress: params.fixedAddress.address,
    destinationTag: null,
    depositSalt: null,
    depositFactory: null,
    depositDeployed: 2,
    fellBackToFixed: false,
  }

  if (mode !== DEPOSIT_MODE.Create2) {
    return fixed
  }

  if (!isCreate2SupportedChain(params.chainId)) {
    return {
      ...fixed,
      fellBackToFixed: true,
      fallbackReason: 'Per-invoice deposits are not available for this chain',
    }
  }

  const scheme = depositSchemeForChain(params.chainId)

  if (scheme === 'hd') {
    const hd = await resolveHdInvoiceDeposit({
      userId: params.userId,
      storeId: params.storeId,
      orderId: params.orderId,
      chainId: params.chainId,
      network,
    })
    if (!hd.ok) {
      return {
        ...fixed,
        fellBackToFixed: true,
        fallbackReason: hd.message,
      }
    }
    const addressOk = await WEB3.checkAddress(
      params.network === 1,
      params.chainId as CHAINS,
      hd.account.address
    )
    if (!addressOk) {
      return {
        ...fixed,
        fellBackToFixed: true,
        fallbackReason: 'derived invoice address failed validation',
      }
    }
    await registerWatchAddress({
      storeId: params.storeId,
      orderId: params.orderId,
      chainId: params.chainId,
      network,
      address: hd.account.address,
    })
    return {
      depositMode: DEPOSIT_MODE.Create2,
      destinationAddress: hd.account.address,
      destinationTag: null,
      depositSalt: hd.account.salt,
      depositFactory: null,
      depositDeployed: 1,
      fellBackToFixed: false,
    }
  }

  if (scheme === 'xrp_tag') {
    const xrp = await resolveXrpInvoiceDeposit({
      userId: params.userId,
      storeId: params.storeId,
      orderId: params.orderId,
      network,
    })
    if (!xrp.ok) {
      return {
        ...fixed,
        fellBackToFixed: true,
        fallbackReason: xrp.message,
      }
    }
    await registerWatchAddress({
      storeId: params.storeId,
      orderId: params.orderId,
      chainId: params.chainId,
      network,
      address: xrp.address,
    })
    return {
      depositMode: DEPOSIT_MODE.Create2,
      destinationAddress: xrp.address,
      destinationTag: xrp.destinationTag,
      depositSalt: xrp.salt,
      depositFactory: null,
      depositDeployed: 1,
      fellBackToFixed: false,
    }
  }

  if (!isCreate2FactoryChain(params.chainId) || !isCreate2Configured(create2)) {
    return {
      ...fixed,
      fellBackToFixed: true,
      fallbackReason: `create2 addresses are not configured for chain=${params.chainId} network=${network}`,
    }
  }

  try {
    const salt = buildDepositSalt(params.storeId, params.orderId)
    const predicted = predictCreate2DepositAddress({
      factoryAddress: create2.create2_factory_address,
      implementationAddress: create2.create2_implementation_address,
      salt,
      chainId: params.chainId,
    })

    const addressOk = await WEB3.checkAddress(
      params.network === 1,
      params.chainId as CHAINS,
      predicted.displayAddress
    )
    if (!addressOk) {
      return {
        ...fixed,
        fellBackToFixed: true,
        fallbackReason: 'predicted CREATE2 address failed validation',
      }
    }

    await registerWatchAddress({
      storeId: params.storeId,
      orderId: params.orderId,
      chainId: params.chainId,
      network,
      address: predicted.displayAddress,
    })

    return {
      depositMode: DEPOSIT_MODE.Create2,
      destinationAddress: predicted.displayAddress,
      destinationTag: null,
      depositSalt: predicted.salt,
      depositFactory: String(create2.create2_factory_address).trim(),
      depositDeployed: 2,
      fellBackToFixed: false,
    }
  } catch (e) {
    console.error('[create2] resolve failed; falling back to fixed address', e)
    return {
      ...fixed,
      fellBackToFixed: true,
      fallbackReason: e instanceof Error ? e.message : 'create2 resolve failed',
    }
  }
}
