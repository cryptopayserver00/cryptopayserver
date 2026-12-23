import { BLOCKSCAN } from '@/packages/web3/block_scan'
import { WEB3 } from '@/packages/web3'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { DEPOSIT_MODE } from '@/packages/constants'
import {
  buildDepositSalt,
  isCreate2Configured,
  predictCreate2DepositAddress,
} from '@/lib/create2/address'
import { withCreate2ForNetwork, type EscrowSettingsRow } from '@/lib/escrow/settings'
import type { CpsNetworkId } from '@/lib/network'

export type FixedDepositSource = {
  address: string
}

export type ResolvedDeposit = {
  depositMode: string
  destinationAddress: string
  depositSalt: string | null
  depositFactory: string | null
  depositDeployed: number
  /** true when create2 was requested but fell back to fixed */
  fellBackToFixed: boolean
  fallbackReason?: string
}

/**
 * Choose invoice destination: CREATE2 when configured, otherwise the store fixed address.
 * Registers CREATE2 addresses with Blockscan so schedule_blockscan can see deposits.
 */
export async function resolveInvoiceDepositAddress(params: {
  storeId: number
  orderId: number
  chainId: number
  network: number
  escrowSettings: EscrowSettingsRow
  fixedAddress: FixedDepositSource
}): Promise<ResolvedDeposit> {
  const mode = String(params.escrowSettings.deposit_mode || DEPOSIT_MODE.Fixed).toLowerCase()
  const network = (params.network === 1 ? 1 : 2) as CpsNetworkId
  const create2 = withCreate2ForNetwork(params.escrowSettings, network)
  const fixed: ResolvedDeposit = {
    depositMode: DEPOSIT_MODE.Fixed,
    destinationAddress: params.fixedAddress.address,
    depositSalt: null,
    depositFactory: null,
    depositDeployed: 2,
    fellBackToFixed: false,
  }

  if (mode !== DEPOSIT_MODE.Create2) {
    return fixed
  }

  if (!isCreate2Configured(create2)) {
    return {
      ...fixed,
      fellBackToFixed: true,
      fallbackReason: `create2 addresses are not configured for network=${network}`,
    }
  }

  // Phase 2 focuses on Tron USDT; other chains can reuse the same predictor once factories are set.
  if (Number(params.chainId) !== CHAINS.TRON) {
    return {
      ...fixed,
      fellBackToFixed: true,
      fallbackReason: 'CREATE2 deposits are currently enabled for Tron only',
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

    const chainIds = WEB3.getChainIds(params.network === 1, params.chainId as CHAINS)
    const [registered] = await BLOCKSCAN.bulkStoreUserWallet([
      {
        address: predicted.displayAddress,
        chain_id: Number(chainIds),
        account_ref: BLOCKSCAN.cpsCreate2AccountRef(params.storeId, params.orderId),
      },
    ])
    if (!registered) {
      console.warn(
        '[create2] Blockscan registration failed; invoice will still use CREATE2 address',
        predicted.displayAddress
      )
    }

    return {
      depositMode: DEPOSIT_MODE.Create2,
      destinationAddress: predicted.displayAddress,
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
