import { CHAINS } from '@/packages/constants/blockchain/chain'
import { isEvmCreate2Chain } from '@/lib/create2/supported'
import {
  loadStoreTronDeployWallet,
  loadStoreTronDeployWalletMeta,
  type StoreTronWallet,
  type StoreTronWalletMeta,
} from '@/lib/create2/store-tron-wallet'
import {
  loadStoreEvmDeployWallet,
  loadStoreEvmDeployWalletMeta,
  type StoreEvmWallet,
  type StoreEvmWalletMeta,
} from '@/lib/create2/store-evm-wallet'

export type StoreCreate2WalletMeta = (StoreTronWalletMeta | StoreEvmWalletMeta) & {
  chainId: number
}

export type StoreCreate2Wallet = (StoreTronWallet | StoreEvmWallet) & {
  chainId: number
}

export async function loadStoreCreate2DeployWalletMeta(params: {
  userId: number
  storeId: number
  network: number
  chainId: number
}): Promise<{ ok: true; wallet: StoreCreate2WalletMeta } | { ok: false; message: string }> {
  const chainId = Number(params.chainId) || CHAINS.TRON
  if (chainId === CHAINS.TRON) {
    const loaded = await loadStoreTronDeployWalletMeta(params)
    if (!loaded.ok) return loaded
    return { ok: true, wallet: { ...loaded.wallet, chainId } }
  }
  if (isEvmCreate2Chain(chainId)) {
    return loadStoreEvmDeployWalletMeta({ ...params, chainId })
  }
  return { ok: false, message: 'CREATE2 deploy is supported for Tron and EVM chains' }
}

export async function loadStoreCreate2DeployWallet(params: {
  userId: number
  storeId: number
  network: number
  chainId: number
}): Promise<{ ok: true; wallet: StoreCreate2Wallet } | { ok: false; message: string }> {
  const chainId = Number(params.chainId) || CHAINS.TRON
  if (chainId === CHAINS.TRON) {
    const loaded = await loadStoreTronDeployWallet(params)
    if (!loaded.ok) return loaded
    return { ok: true, wallet: { ...loaded.wallet, chainId } }
  }
  if (isEvmCreate2Chain(chainId)) {
    return loadStoreEvmDeployWallet({ ...params, chainId })
  }
  return { ok: false, message: 'CREATE2 deploy is supported for Tron and EVM chains' }
}
