import { createHash } from 'crypto'
import BIP32Factory from 'bip32'
import * as bitcoin from 'bitcoinjs-lib'
import * as ecc from 'tiny-secp256k1'
import { Keypair } from '@solana/web3.js'
import { keyPairFromSeed } from '@ton/crypto'
import { WalletContractV4 } from '@ton/ton'
import { TestNetWallet, Wallet as BchWallet } from 'mainnet-js'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { Bip39 } from '@/packages/web3/bip39'
import { BTC } from '@/packages/web3/chain/btc'
import { LTC } from '@/packages/web3/chain/ltc'
import { BTCTYPE } from '@/packages/web3/types'
import { buildDepositSalt } from '@/lib/create2/address'
import { loadStoreChainWallet } from '@/lib/deposit/store-chain-wallet'
import {
  canDeriveHdInvoiceFromMeta,
  deriveHdInvoiceAddressFromMeta,
} from '@/lib/deposit/hd-xpub'
import { WALLET_KIND } from '@/lib/wallet/kinds'

bitcoin.initEccLib(ecc)
const bip32 = BIP32Factory(ecc)

export type HdInvoiceAccount = {
  address: string
  privateKey: string
  salt: string
  index: number
  note: string
}

function invoiceIndex(salt: string): number {
  const hex = salt.replace(/^0x/i, '')
  return Number.parseInt(hex.slice(0, 8), 16) & 0x7fffffff
}

function invoiceSalt(storeId: number, orderId: number, chainId: number): string {
  return `0x${createHash('sha256')
    .update(buildDepositSalt(storeId, orderId).replace(/^0x/i, ''), 'hex')
    .update(String(chainId))
    .digest('hex')}`
}

function btcTypeFromNote(note: string): BTCTYPE {
  const value = String(note || '').toUpperCase()
  if (value.includes('NESTED')) return BTCTYPE.NESTEDSEGWIT
  if (value.includes('TAPROOT') || value.includes('P2TR')) return BTCTYPE.TAPROOT
  if (value.includes('LEGACY') || value.includes('P2PKH')) return BTCTYPE.LEGACY
  return BTCTYPE.NATIVESEGWIT
}

function btcPath(isMainnet: boolean, type: BTCTYPE, index: number): string {
  const coin = isMainnet ? 0 : 1
  if (type === BTCTYPE.NESTEDSEGWIT) return `m/49'/${coin}'/0'/1/${index}`
  if (type === BTCTYPE.TAPROOT) return `m/86'/${coin}'/0'/1/${index}`
  if (type === BTCTYPE.LEGACY) return `m/44'/${coin}'/0'/1/${index}`
  return `m/84'/${coin}'/0'/1/${index}`
}

function addressFromPriv(params: {
  chainId: number
  isMainnet: boolean
  privateKeyHex: string
  note: string
}): string {
  if (params.chainId === CHAINS.BITCOIN) {
    const type = btcTypeFromNote(params.note)
    if (type === BTCTYPE.NESTEDSEGWIT) {
      return BTC.getAddressP2shP2wpkhFromPrivateKey(params.isMainnet, params.privateKeyHex)
    }
    if (type === BTCTYPE.TAPROOT) {
      return BTC.getAddressP2trFromPrivateKey(params.isMainnet, params.privateKeyHex)
    }
    if (type === BTCTYPE.LEGACY) {
      return BTC.getAddressP2pkhFromPrivateKey(params.isMainnet, params.privateKeyHex)
    }
    return BTC.getAddressP2wpkhFromPrivateKey(params.isMainnet, params.privateKeyHex)
  }
  return LTC.getAddressP2wpkhFromPrivateKey(params.isMainnet, params.privateKeyHex)
}

async function deriveHdAccount(params: {
  chainId: number
  network: number
  mnemonic: string
  note: string
  index: number
}): Promise<{ address: string; privateKey: string; note: string }> {
  const isMainnet = params.network === 1
  const seed = await Bip39.generateSeed(params.mnemonic)

  if (params.chainId === CHAINS.BITCOIN || params.chainId === CHAINS.LITECOIN) {
    const type =
      params.chainId === CHAINS.LITECOIN ? BTCTYPE.NATIVESEGWIT : btcTypeFromNote(params.note)
    const path =
      params.chainId === CHAINS.LITECOIN
        ? `m/84'/${isMainnet ? 2 : 1}'/0'/1/${params.index}`
        : btcPath(isMainnet, type, params.index)
    const network =
      params.chainId === CHAINS.LITECOIN ? LTC.getNetwork(isMainnet) : BTC.getNetwork(isMainnet)
    const node = bip32.fromSeed(seed, network)
    const privateKey = node.derivePath(path).privateKey?.toString('hex')
    if (!privateKey) throw new Error('Failed to derive invoice private key')
    return {
      address: addressFromPriv({
        chainId: params.chainId,
        isMainnet,
        privateKeyHex: privateKey,
        note: params.note,
      }),
      privateKey,
      note: type,
    }
  }

  if (params.chainId === CHAINS.BITCOINCASH) {
    const path = `m/44'/${isMainnet ? 145 : 1}'/0'/1/${params.index}`
    const wallet = isMainnet
      ? await BchWallet.fromSeed(params.mnemonic, path)
      : await TestNetWallet.fromSeed(params.mnemonic, path)
    return {
      address: String(wallet.cashaddr || ''),
      privateKey: String(wallet.privateKeyWif || ''),
      note: 'BITCOINCASH',
    }
  }

  if (params.chainId === CHAINS.SOLANA) {
    const seed32 = createHash('sha256')
      .update(seed)
      .update(`cps-invoice-${params.index}`)
      .digest()
    const keypair = Keypair.fromSeed(Uint8Array.from(seed32))
    return {
      address: keypair.publicKey.toBase58(),
      privateKey: keypair.secretKey.toString(),
      note: 'SOLANA',
    }
  }

  if (params.chainId === CHAINS.TON) {
    const seed32 = createHash('sha256')
      .update(seed)
      .update(`cps-invoice-ton-${params.index}`)
      .digest()
    const keyPair = keyPairFromSeed(seed32)
    const wallet = WalletContractV4.create({ publicKey: keyPair.publicKey, workchain: 0 })
    return {
      address: wallet.address.toString({
        urlSafe: true,
        bounceable: false,
        testOnly: !isMainnet,
      }),
      privateKey: Buffer.from(keyPair.secretKey).toString('hex'),
      note: 'TON',
    }
  }

  throw new Error('HD invoice addresses are not available for this chain')
}

export async function resolveHdInvoiceDeposit(params: {
  userId: number
  storeId: number
  orderId: number
  chainId: number
  network: number
}): Promise<
  | { ok: true; account: HdInvoiceAccount; treasury: string }
  | { ok: false; message: string }
> {
  const loaded = await loadStoreChainWallet(params)
  if (!loaded.ok) return loaded

  const salt = invoiceSalt(params.storeId, params.orderId, params.chainId)
  const index = invoiceIndex(salt)

  if (loaded.wallet.kind !== WALLET_KIND.Hd || !loaded.wallet.mnemonic) {
    if (
      !canDeriveHdInvoiceFromMeta({
        kind: loaded.wallet.kind,
        hardwareMeta: loaded.wallet.hardwareMeta,
        chainId: params.chainId,
        network: params.network,
        note: loaded.wallet.note,
      })
    ) {
      return {
        ok: false,
        message:
          'Per-invoice HD deposits need the store HD mnemonic, or an account xpub on a watch-only/hardware wallet',
      }
    }
    try {
      const derived = await deriveHdInvoiceAddressFromMeta({
        hardwareMeta: loaded.wallet.hardwareMeta,
        chainId: params.chainId,
        network: params.network,
        note: loaded.wallet.note,
        index,
      })
      if (!derived.address) {
        return { ok: false, message: 'Failed to derive invoice address' }
      }
      return {
        ok: true,
        treasury: loaded.wallet.address,
        account: {
          address: derived.address,
          privateKey: '',
          salt,
          index,
          note: derived.note,
        },
      }
    } catch (e) {
      return {
        ok: false,
        message: e instanceof Error ? e.message : 'HD invoice derivation failed',
      }
    }
  }

  try {
    const derived = await deriveHdAccount({
      chainId: params.chainId,
      network: params.network,
      mnemonic: loaded.wallet.mnemonic,
      note: loaded.wallet.note,
      index,
    })
    if (!derived.address) {
      return { ok: false, message: 'Failed to derive invoice address' }
    }
    return {
      ok: true,
      treasury: loaded.wallet.address,
      account: {
        address: derived.address,
        privateKey: derived.privateKey,
        salt,
        index,
        note: derived.note,
      },
    }
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : 'HD invoice derivation failed',
    }
  }
}

export async function loadHdInvoiceSigningAccount(params: {
  userId: number
  storeId: number
  orderId: number
  chainId: number
  network: number
  expectedAddress: string
}): Promise<{ ok: true; account: HdInvoiceAccount } | { ok: false; message: string }> {
  const resolved = await resolveHdInvoiceDeposit(params)
  if (!resolved.ok) return resolved
  if (resolved.account.address !== params.expectedAddress) {
    return { ok: false, message: 'Derived invoice address does not match the invoice' }
  }
  return { ok: true, account: resolved.account }
}
