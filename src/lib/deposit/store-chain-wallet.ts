import { prisma } from '@/lib/prisma'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { decryptAndUpgrade } from '@/lib/crypto/secrets'
import { isEvmChain, signerAddressChainId } from '@/lib/escrow/chain-capabilities'
import { isReceiveOnlyWalletKind, normalizeWalletKind } from '@/lib/wallet/kinds'

export type StoreChainWallet = {
  walletId: number
  addressId: number
  address: string
  note: string
  kind: string
  mnemonic: string
  hardwareMeta: string
  receiveOnly: boolean
  chainId: number
  network: number
}

export async function loadStoreChainWallet(params: {
  userId: number
  storeId: number
  network: number
  chainId: number
}): Promise<{ ok: true; wallet: StoreChainWallet } | { ok: false; message: string }> {
  const chainId = Number(params.chainId)
  const payment = await prisma.payment_settings.findFirst({
    where: {
      user_id: params.userId,
      store_id: params.storeId,
      chain_id: chainId,
      network: params.network,
      status: 1,
    },
    select: { current_used_address_id: true },
  })
  if (!payment?.current_used_address_id) {
    return { ok: false, message: 'Enable a wallet payment address for this chain and network first' }
  }

  const address = await prisma.addresses.findFirst({
    where: {
      id: payment.current_used_address_id,
      user_id: params.userId,
      chain_id: signerAddressChainId(chainId),
      network: params.network,
      status: 1,
    },
    select: {
      id: true,
      wallet_id: true,
      address: true,
      note: true,
      chain_id: true,
      network: true,
    },
  })
  if (!address) {
    return { ok: false, message: 'Store payment address not found' }
  }

  const wallet = await prisma.wallets.findFirst({
    where: {
      id: address.wallet_id,
      user_id: params.userId,
      store_id: params.storeId,
      status: 1,
    },
    select: { id: true, mnemonic: true, kind: true, hardware_meta: true },
  })
  if (!wallet) {
    return { ok: false, message: 'Store wallet not found' }
  }

  const mnemonicUpgrade = decryptAndUpgrade(wallet.mnemonic || '')
  if (mnemonicUpgrade.upgraded) {
    await prisma.wallets.update({
      where: { id: wallet.id },
      data: { mnemonic: mnemonicUpgrade.upgraded },
    })
  }

  return {
    ok: true,
    wallet: {
      walletId: wallet.id,
      addressId: address.id,
      address: address.address,
      note: address.note,
      kind: normalizeWalletKind(wallet.kind),
      mnemonic: String(mnemonicUpgrade.plaintext || '').trim(),
      hardwareMeta: String(wallet.hardware_meta || ''),
      receiveOnly: isReceiveOnlyWalletKind(wallet.kind),
      chainId,
      network: params.network,
    },
  }
}

export function addressLookupChainId(chainId: number): number {
  return isEvmChain(chainId) ? CHAINS.ETHEREUM : Number(chainId)
}
