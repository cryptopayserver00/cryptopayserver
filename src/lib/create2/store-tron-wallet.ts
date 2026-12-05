import { prisma } from '@/lib/prisma'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { decryptAndUpgrade } from '@/lib/crypto/secrets'

export type StoreTronWalletMeta = {
  walletId: number
  addressId: number
  address: string
  hasWalletPassword: boolean
}

export type StoreTronWallet = StoreTronWalletMeta & {
  privateKey: string
}

async function findStoreTronPaymentAddress(params: {
  userId: number
  storeId: number
  network: number
}) {
  const payment = await prisma.payment_settings.findFirst({
    where: {
      user_id: params.userId,
      store_id: params.storeId,
      chain_id: CHAINS.TRON,
      network: params.network,
      status: 1,
    },
    select: { current_used_address_id: true },
  })
  if (!payment?.current_used_address_id) {
    return { ok: false as const, message: 'Enable a Tron wallet/payment setting for this network first' }
  }

  const address = await prisma.addresses.findFirst({
    where: {
      id: payment.current_used_address_id,
      user_id: params.userId,
      chain_id: CHAINS.TRON,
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
    return { ok: false as const, message: 'Tron payment address not found' }
  }

  const wallet = await prisma.wallets.findFirst({
    where: {
      id: address.wallet_id,
      user_id: params.userId,
      store_id: params.storeId,
      status: 1,
    },
    select: { id: true, password: true },
  })
  if (!wallet) {
    return { ok: false as const, message: 'Store wallet not found' }
  }

  return {
    ok: true as const,
    address,
    wallet,
  }
}

/** Public metadata for deploy preview — does not decrypt keys. */
export async function loadStoreTronDeployWalletMeta(params: {
  userId: number
  storeId: number
  network: number
}): Promise<{ ok: true; wallet: StoreTronWalletMeta } | { ok: false; message: string }> {
  const found = await findStoreTronPaymentAddress(params)
  if (!found.ok) return found

  return {
    ok: true,
    wallet: {
      walletId: found.wallet.id,
      addressId: found.address.id,
      address: found.address.address,
      hasWalletPassword: Boolean(found.wallet.password),
    },
  }
}

/**
 * Resolve the store's active Tron payment address and decrypt its private key.
 * Caller must already have verified account + wallet passwords.
 */
export async function loadStoreTronDeployWallet(params: {
  userId: number
  storeId: number
  network: number
}): Promise<{ ok: true; wallet: StoreTronWallet } | { ok: false; message: string }> {
  const found = await findStoreTronPaymentAddress(params)
  if (!found.ok) return found

  const unlocked = decryptAndUpgrade(found.address.private_key)
  if (unlocked.upgraded) {
    await prisma.addresses.update({
      where: { id: found.address.id },
      data: { private_key: unlocked.upgraded },
    })
  }

  return {
    ok: true,
    wallet: {
      walletId: found.wallet.id,
      addressId: found.address.id,
      address: found.address.address,
      privateKey: unlocked.plaintext,
      hasWalletPassword: Boolean(found.wallet.password),
    },
  }
}
