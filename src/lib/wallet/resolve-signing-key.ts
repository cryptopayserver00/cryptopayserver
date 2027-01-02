import { prisma } from '@/lib/prisma'
import { WEB3 } from '@/packages/web3'
import { Bip39 } from '@/packages/web3/bip39'
import { CHAINS } from '@/packages/constants/blockchain'
import { decryptAndUpgrade } from '@/lib/crypto/secrets'
import { RECEIVE_ONLY_MESSAGE, isReceiveOnlyWalletKind } from '@/lib/wallet/kinds'

export type SigningKeySource = 'hd' | 'imported_pk'

export type SigningMaterial = {
  privateKey: string
  mnemonic: string
  address: string
  note: string
  chainId: number
  network: number
  source: SigningKeySource
  walletId: number
  addressId: number
}

type AddressRow = {
  id: number
  address: string
  private_key: string
  note: string
  chain_id: number
  network: number
  wallet_id: number
}

type WalletRow = {
  id: number
  mnemonic: string
  kind?: string
}

function addressesEqual(a: string, b: string, chainId: number): boolean {
  const left = String(a || '').trim()
  const right = String(b || '').trim()
  if (!left || !right) return false
  // EVM addresses are case-insensitive; others keep exact match.
  if (
    chainId === CHAINS.ETHEREUM ||
    chainId === CHAINS.BSC ||
    chainId === CHAINS.ARBITRUM ||
    chainId === CHAINS.ARBITRUMNOVA ||
    chainId === CHAINS.AVALANCHE ||
    chainId === CHAINS.POLYGON ||
    chainId === CHAINS.BASE ||
    chainId === CHAINS.OPTIMISM
  ) {
    return left.toLowerCase() === right.toLowerCase()
  }
  return left === right
}

function notesCompatible(storedNote: string, derivedNote: string | undefined): boolean {
  const a = String(storedNote || '').trim()
  const b = String(derivedNote || '').trim()
  if (!a || !b) return true
  return a === b
}

async function derivePrivateKeyFromMnemonic(opts: {
  mnemonic: string
  chainId: number
  network: number
  note: string
  address: string
}): Promise<string | null> {
  const isMainnet = opts.network === 1
  const seed = await Bip39.generateSeed(opts.mnemonic)
  const accounts = await WEB3.createAccountBySeed(isMainnet, seed, opts.mnemonic)

  const match =
    accounts.find(
      (account) =>
        account.chain === opts.chainId &&
        account.isMainnet === isMainnet &&
        notesCompatible(opts.note, account.note) &&
        addressesEqual(account.address, opts.address, opts.chainId) &&
        Boolean(account.privateKey)
    ) ||
    accounts.find(
      (account) =>
        account.chain === opts.chainId &&
        account.isMainnet === isMainnet &&
        addressesEqual(account.address, opts.address, opts.chainId) &&
        Boolean(account.privateKey)
    )

  return match?.privateKey ? String(match.privateKey) : null
}

/**
 * Resolve signing material for an address.
 * Prefer HD derivation from wallet mnemonic (no DB private key needed).
 * Fall back to encrypted `addresses.private_key` for imported-key wallets.
 *
 * When HD succeeds and a stale private_key ciphertext remains, clear it (lazy migration).
 */
export async function resolveSigningKey(opts: {
  address: AddressRow
  wallet: WalletRow
  /** Default true — wipe stored private_key after successful HD derive. */
  clearStoredPrivateKey?: boolean
}): Promise<SigningMaterial> {
  const clearStored = opts.clearStoredPrivateKey !== false

  let kind = opts.wallet.kind
  if (kind == null) {
    const row = await prisma.wallets.findFirst({
      where: { id: opts.wallet.id },
      select: { kind: true },
    })
    kind = row?.kind
  }
  if (isReceiveOnlyWalletKind(kind)) {
    throw new Error(RECEIVE_ONLY_MESSAGE)
  }

  const mnemonicUpgrade = decryptAndUpgrade(opts.wallet.mnemonic)
  if (mnemonicUpgrade.upgraded) {
    await prisma.wallets.update({
      where: { id: opts.wallet.id },
      data: { mnemonic: mnemonicUpgrade.upgraded },
    })
  }

  const mnemonic = String(mnemonicUpgrade.plaintext || '').trim()
  if (mnemonic) {
    const derived = await derivePrivateKeyFromMnemonic({
      mnemonic,
      chainId: opts.address.chain_id,
      network: opts.address.network,
      note: opts.address.note,
      address: opts.address.address,
    })
    if (!derived) {
      throw new Error(
        `HD derive failed for address ${opts.address.address} (chain ${opts.address.chain_id})`
      )
    }

    if (clearStored && String(opts.address.private_key || '').trim()) {
      await prisma.addresses.update({
        where: { id: opts.address.id },
        data: { private_key: '' },
      })
    }

    return {
      privateKey: derived,
      mnemonic,
      address: opts.address.address,
      note: opts.address.note || '',
      chainId: opts.address.chain_id,
      network: opts.address.network,
      source: 'hd',
      walletId: opts.wallet.id,
      addressId: opts.address.id,
    }
  }

  // Imported private-key wallet (no mnemonic).
  const keyUpgrade = decryptAndUpgrade(opts.address.private_key)
  if (!String(keyUpgrade.plaintext || '').trim()) {
    throw new Error('No mnemonic or private key available for this address')
  }
  if (keyUpgrade.upgraded) {
    await prisma.addresses.update({
      where: { id: opts.address.id },
      data: { private_key: keyUpgrade.upgraded },
    })
  }

  return {
    privateKey: keyUpgrade.plaintext,
    mnemonic: '',
    address: opts.address.address,
    note: opts.address.note || '',
    chainId: opts.address.chain_id,
    network: opts.address.network,
    source: 'imported_pk',
    walletId: opts.wallet.id,
    addressId: opts.address.id,
  }
}

/** Convenience: load address + wallet rows then resolve. */
export async function resolveSigningKeyByAddressId(opts: {
  addressId: number
  userId: number
  storeId?: number
}): Promise<SigningMaterial> {
  const address = await prisma.addresses.findFirst({
    where: {
      id: opts.addressId,
      user_id: opts.userId,
      status: 1,
    },
    select: {
      id: true,
      address: true,
      private_key: true,
      note: true,
      chain_id: true,
      network: true,
      wallet_id: true,
    },
  })
  if (!address) {
    throw new Error('Address not found')
  }

  const wallet = await prisma.wallets.findFirst({
    where: {
      id: address.wallet_id,
      user_id: opts.userId,
      status: 1,
      ...(opts.storeId ? { store_id: opts.storeId } : {}),
    },
    select: { id: true, mnemonic: true, kind: true },
  })
  if (!wallet) {
    throw new Error('Wallet not found')
  }

  return resolveSigningKey({ address, wallet })
}
