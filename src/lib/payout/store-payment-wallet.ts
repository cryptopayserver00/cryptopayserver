import { prisma } from '@/lib/prisma'
import { CHAINS, ETHEREUM_CATEGORY_CHAINS } from '@/packages/constants/blockchain'
import { decryptAndUpgrade } from '@/lib/crypto/secrets'

export type StorePaymentWallet = {
  walletId: number
  addressId: number
  address: string
  privateKey: string
  mnemonic: string
  chainId: number
  network: number
}

function paymentDbChainId(chainId: number): number {
  if (ETHEREUM_CATEGORY_CHAINS.includes(chainId as CHAINS)) {
    return CHAINS.ETHEREUM
  }
  return chainId
}

/**
 * Load the store's active payment address for a chain/network and decrypt keys.
 * Same trust model as CREATE2 auto-sweep: ENCRYPTION_KEY unlocks material; no UI password.
 */
export async function loadStorePaymentWallet(params: {
  userId: number
  storeId: number
  chainId: number
  network: number
}): Promise<{ ok: true; wallet: StorePaymentWallet } | { ok: false; message: string }> {
  const dbChainId = paymentDbChainId(params.chainId)

  const payment = await prisma.payment_settings.findFirst({
    where: {
      user_id: params.userId,
      store_id: params.storeId,
      chain_id: params.chainId,
      network: params.network,
      status: 1,
    },
    select: { current_used_address_id: true },
  })
  if (!payment?.current_used_address_id) {
    // EVM L2s sometimes share ETH payment settings keyed as ETHEREUM.
    if (dbChainId !== params.chainId) {
      const ethPayment = await prisma.payment_settings.findFirst({
        where: {
          user_id: params.userId,
          store_id: params.storeId,
          chain_id: dbChainId,
          network: params.network,
          status: 1,
        },
        select: { current_used_address_id: true },
      })
      if (!ethPayment?.current_used_address_id) {
        return { ok: false, message: 'No payment wallet configured for this chain/network' }
      }
      return loadAddress({
        userId: params.userId,
        storeId: params.storeId,
        addressId: ethPayment.current_used_address_id,
        dbChainId,
        chainId: params.chainId,
        network: params.network,
      })
    }
    return { ok: false, message: 'No payment wallet configured for this chain/network' }
  }

  return loadAddress({
    userId: params.userId,
    storeId: params.storeId,
    addressId: payment.current_used_address_id,
    dbChainId,
    chainId: params.chainId,
    network: params.network,
  })
}

async function loadAddress(params: {
  userId: number
  storeId: number
  addressId: number
  dbChainId: number
  chainId: number
  network: number
}): Promise<{ ok: true; wallet: StorePaymentWallet } | { ok: false; message: string }> {
  const address = await prisma.addresses.findFirst({
    where: {
      id: params.addressId,
      user_id: params.userId,
      chain_id: params.dbChainId,
      network: params.network,
      status: 1,
    },
    select: {
      id: true,
      wallet_id: true,
      address: true,
      private_key: true,
    },
  })
  if (!address) {
    return { ok: false, message: 'Payment address not found' }
  }

  const wallet = await prisma.wallets.findFirst({
    where: {
      id: address.wallet_id,
      user_id: params.userId,
      store_id: params.storeId,
      status: 1,
    },
    select: { id: true, mnemonic: true },
  })
  if (!wallet) {
    return { ok: false, message: 'Store wallet not found' }
  }

  const unlockedKey = decryptAndUpgrade(address.private_key)
  const unlockedMnemonic = decryptAndUpgrade(wallet.mnemonic)
  if (unlockedKey.upgraded) {
    await prisma.addresses.update({
      where: { id: address.id },
      data: { private_key: unlockedKey.upgraded },
    })
  }
  if (unlockedMnemonic.upgraded) {
    await prisma.wallets.update({
      where: { id: wallet.id },
      data: { mnemonic: unlockedMnemonic.upgraded },
    })
  }

  return {
    ok: true,
    wallet: {
      walletId: wallet.id,
      addressId: address.id,
      address: address.address,
      privateKey: unlockedKey.plaintext,
      mnemonic: unlockedMnemonic.plaintext,
      chainId: params.chainId,
      network: params.network,
    },
  }
}
