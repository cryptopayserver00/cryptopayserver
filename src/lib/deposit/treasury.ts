import { CHAINS } from '@/packages/constants/blockchain/chain'
import { PAYOUT_MODE } from '@/packages/constants'
import { getPayoutSettingForChain } from '@/lib/payout/settings'
import { normalizePayoutMode, parseMultisigSigners } from '@/lib/payout/executor'
import { buildUtxoMultisigAddress } from '@/lib/payout/multisig-chain'
import { buildBchMultisigAddress } from '@/lib/payout/bch-multisig'
import { loadStoreChainWallet } from '@/lib/deposit/store-chain-wallet'
import { multisigSchemeForChain } from '@/lib/escrow/chain-capabilities'

export async function resolveInvoiceTreasuryAddress(params: {
  userId: number
  storeId: number
  chainId: number
  network: number
  configuredTreasury?: string
}): Promise<string> {
  const configured = String(params.configuredTreasury || '').trim()
  if (configured) return configured

  const payout = await getPayoutSettingForChain({
    storeId: params.storeId,
    userId: params.userId,
    chainId: params.chainId,
    network: params.network,
  })
  if (payout && normalizePayoutMode(payout.payout_mode) === PAYOUT_MODE.Multisig) {
    const scheme = multisigSchemeForChain(params.chainId)
    const signers = parseMultisigSigners(payout.multisig_signers)
    const threshold = Math.max(1, Number(payout.multisig_threshold || 1))
    if (scheme === 'utxo_p2wsh' && signers.length >= threshold) {
      return buildUtxoMultisigAddress({
        chainId: params.chainId,
        network: params.network,
        threshold,
        signers,
      })
    }
    if (scheme === 'utxo_p2sh' && signers.length >= threshold) {
      return buildBchMultisigAddress({
        network: params.network,
        threshold,
        signers,
      }).address
    }
    const treasury = String(payout.multisig_safe_address || '').trim()
    if (treasury) return treasury
  }

  const loaded = await loadStoreChainWallet(params)
  if (!loaded.ok) throw new Error(loaded.message)
  return loaded.wallet.address
}

export function isUtxoTreasuryChain(chainId: number): boolean {
  return (
    chainId === CHAINS.BITCOIN || chainId === CHAINS.LITECOIN || chainId === CHAINS.BITCOINCASH
  )
}
