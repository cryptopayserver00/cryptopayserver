import { prisma } from '@/lib/prisma'
import { CHAINS, ETHEREUM_CATEGORY_CHAINS } from '@/packages/constants/blockchain/chain'
import { resolveSigningKey } from '@/lib/wallet/resolve-signing-key'

export type StoreEvmWalletMeta = {
  walletId: number
  addressId: number
  address: string
  hasWalletPassword: boolean
  chainId: number
}

export type StoreEvmWallet = StoreEvmWalletMeta & {
  privateKey: string
}

async function findStoreEvmPaymentAddress(params: {
  userId: number
  storeId: number
  network: number
  chainId: number
}) {
  const chainId = Number(params.chainId)
  if (!ETHEREUM_CATEGORY_CHAINS.includes(chainId as CHAINS)) {
    return { ok: false as const, message: 'EVM chain required' }
  }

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
    return {
      ok: false as const,
      message: 'Enable an EVM wallet/payment setting for this chain and network first',
    }
  }

  const address = await prisma.addresses.findFirst({
    where: {
      id: payment.current_used_address_id,
      user_id: params.userId,
      chain_id: CHAINS.ETHEREUM,
      network: params.network,
      status: 1,
    },
    select: {
      id: true,
      wallet_id: true,
      address: true,
      private_key: true,
      note: true,
      chain_id: true,
      network: true,
    },
  })
  if (!address) {
    return { ok: false as const, message: 'EVM payment address not found' }
  }

  const wallet = await prisma.wallets.findFirst({
    where: {
      id: address.wallet_id,
      user_id: params.userId,
      store_id: params.storeId,
      status: 1,
    },
    select: { id: true, password: true, mnemonic: true },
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

export async function loadStoreEvmDeployWalletMeta(params: {
  userId: number
  storeId: number
  network: number
  chainId: number
}): Promise<{ ok: true; wallet: StoreEvmWalletMeta } | { ok: false; message: string }> {
  const found = await findStoreEvmPaymentAddress(params)
  if (!found.ok) return found

  return {
    ok: true,
    wallet: {
      walletId: found.wallet.id,
      addressId: found.address.id,
      address: found.address.address,
      hasWalletPassword: Boolean(found.wallet.password),
      chainId: Number(params.chainId),
    },
  }
}

export async function loadStoreEvmDeployWallet(params: {
  userId: number
  storeId: number
  network: number
  chainId: number
}): Promise<{ ok: true; wallet: StoreEvmWallet } | { ok: false; message: string }> {
  const found = await findStoreEvmPaymentAddress(params)
  if (!found.ok) return found

  try {
    const signing = await resolveSigningKey({
      address: found.address,
      wallet: found.wallet,
    })
    return {
      ok: true,
      wallet: {
        walletId: found.wallet.id,
        addressId: found.address.id,
        address: found.address.address,
        privateKey: signing.privateKey,
        hasWalletPassword: Boolean(found.wallet.password),
        chainId: Number(params.chainId),
      },
    }
  } catch (e) {
    console.error(e)
    return {
      ok: false,
      message: e instanceof Error ? e.message : 'Failed to resolve EVM signing key',
    }
  }
}
