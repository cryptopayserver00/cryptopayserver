import { Wallet } from 'xrpl'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { XRP } from '@/packages/web3/chain/xrp'
import { PAYOUT_MODE } from '@/packages/constants'
import { getPayoutSettingForChain } from '@/lib/payout/settings'
import { normalizePayoutMode, parseMultisigSigners } from '@/lib/payout/executor'
import { loadStorePaymentWallet } from '@/lib/payout/store-payment-wallet'
import { resolveInvoiceTreasuryAddress } from '@/lib/deposit/treasury'
import { getOrCreateEscrowSettings, withCreate2ForChain } from '@/lib/escrow/settings'

function xrpWalletFromKey(privateKey: string, mnemonic?: string): Wallet {
  const seed = String(mnemonic || '').trim()
  if (seed) return Wallet.fromMnemonic(seed)
  const key = String(privateKey || '').trim()
  if (key.startsWith('s')) return Wallet.fromSeed(key)
  try {
    return Wallet.fromSecret(key)
  } catch {
    return Wallet.fromMnemonic(key)
  }
}

export async function xrpAccountHasSignerList(network: number, account: string): Promise<boolean> {
  const client = XRP.getXrpClient(network === 1)
  try {
    await client.connect()
    const objects = await client.request({
      command: 'account_objects',
      account,
      type: 'signer_list',
      ledger_index: 'validated',
    })
    return Array.isArray(objects.result.account_objects) && objects.result.account_objects.length > 0
  } catch {
    return false
  } finally {
    await client.disconnect()
  }
}

export async function applyXrpSignerList(params: {
  userId: number
  storeId: number
  network: number
}): Promise<{ ok: true; hash: string; account: string } | { ok: false; message: string }> {
  const setting = await getPayoutSettingForChain({
    storeId: params.storeId,
    userId: params.userId,
    chainId: CHAINS.XRP,
    network: params.network,
  })
  if (!setting || normalizePayoutMode(setting.payout_mode) !== PAYOUT_MODE.Multisig) {
    return { ok: false, message: 'Set XRP payout mode to multisig first' }
  }
  const signers = parseMultisigSigners(setting.multisig_signers)
  const threshold = Math.max(1, Number(setting.multisig_threshold || 1))
  if (signers.length < threshold) {
    return { ok: false, message: 'Configure enough XRP signer addresses for the threshold' }
  }

  const loaded = await loadStorePaymentWallet({
    userId: params.userId,
    storeId: params.storeId,
    chainId: CHAINS.XRP,
    network: params.network,
  })
  if (!loaded.ok) return loaded

  const settings = await getOrCreateEscrowSettings(params.storeId, params.userId)
  const scoped = withCreate2ForChain(settings, CHAINS.XRP, params.network === 1 ? 1 : 2)
  const treasury = await resolveInvoiceTreasuryAddress({
    userId: params.userId,
    storeId: params.storeId,
    chainId: CHAINS.XRP,
    network: params.network,
    configuredTreasury:
      String(setting.multisig_safe_address || '').trim() || scoped.create2_treasury_address,
  })
  if (treasury !== loaded.wallet.address) {
    return {
      ok: false,
      message:
        'CPS can apply a SignerList only when the XRP treasury is the store payment account. Set the SignerList on that treasury from its own wallet.',
    }
  }
  if (signers.some((signer) => signer === treasury)) {
    return { ok: false, message: 'XRP SignerList entries must be signer accounts, not the treasury itself' }
  }

  const client = XRP.getXrpClient(params.network === 1)
  try {
    await client.connect()
    const wallet = xrpWalletFromKey(loaded.wallet.privateKey, loaded.wallet.mnemonic)
    const prepared = await client.autofill({
      TransactionType: 'SignerListSet',
      Account: treasury,
      SignerQuorum: threshold,
      SignerEntries: signers.map((account) => ({
        SignerEntry: { Account: account, SignerWeight: 1 },
      })),
    })
    const signed = wallet.sign(prepared)
    const submitted = await client.submitAndWait(signed.tx_blob)
    const hash = String((submitted.result as { hash?: string }).hash || '')
    if (!hash) return { ok: false, message: 'SignerListSet returned an empty hash' }
    return { ok: true, hash, account: treasury }
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : 'Failed to apply XRP SignerList',
    }
  } finally {
    await client.disconnect()
  }
}
