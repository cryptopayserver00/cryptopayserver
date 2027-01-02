import BIP32Factory from 'bip32'
import * as bitcoin from 'bitcoinjs-lib'
import * as ecc from 'tiny-secp256k1'
import bs58 from 'bs58'
import { createHash } from 'crypto'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { BTC } from '@/packages/web3/chain/btc'
import { LTC } from '@/packages/web3/chain/ltc'
import { BTCTYPE } from '@/packages/web3/types'
import { WALLET_KIND } from '@/lib/wallet/kinds'
import { TestNetWatchWallet, WatchWallet } from 'mainnet-js'

bitcoin.initEccLib(ecc)
const bip32 = BIP32Factory(ecc)

const XPUB_VERSIONS: Record<string, number> = {
  xpub: 0x0488b21e,
  ypub: 0x049d7cb2,
  zpub: 0x04b24746,
  Ypub: 0x0295b43f,
  Zpub: 0x02aa7ed3,
  tpub: 0x043587cf,
  upub: 0x044a5262,
  vpub: 0x045f1cf6,
  Upub: 0x024289ef,
  Vpub: 0x02575483,
  Ltub: 0x019da462,
  Mtub: 0x01b26ef6,
}

function sha256(data: Buffer): Buffer {
  return createHash('sha256').update(data).digest()
}

function decodeBase58Check(value: string): Buffer {
  const raw = Buffer.from(bs58.decode(value))
  if (raw.length < 5) throw new Error('Invalid extended public key')
  const payload = raw.subarray(0, -4)
  const checksum = raw.subarray(-4)
  const expected = sha256(sha256(payload)).subarray(0, 4)
  if (!checksum.equals(expected)) throw new Error('Invalid extended public key checksum')
  return payload
}

function encodeBase58Check(payload: Buffer): string {
  const checksum = sha256(sha256(payload)).subarray(0, 4)
  return bs58.encode(Buffer.concat([payload, checksum]))
}

export function looksLikeExtendedPublicKey(value: string): boolean {
  const prefix = String(value || '').trim().slice(0, 4)
  return Boolean(XPUB_VERSIONS[prefix])
}

function toStandardXpub(value: string, network: bitcoin.Network): string {
  const payload = Buffer.from(decodeBase58Check(value))
  payload.writeUInt32BE(network.bip32.public, 0)
  return encodeBase58Check(payload)
}

export function accountNodeFromExtendedKey(value: string, network: bitcoin.Network) {
  const node = bip32.fromBase58(toStandardXpub(value, network), network)
  if (node.depth >= 5) return node.derive(0).derive(0) // unused; caller should pass account xpub
  if (node.depth === 4) {
    // leaf parent like m/84'/0'/0'/0 — cannot derive change branch reliably
    throw new Error('Need an account-level xpub to derive invoice addresses')
  }
  return node
}

export function accountNodeFromPublicMaterial(params: {
  publicKey: string
  chainCode: string
  network: bitcoin.Network
}) {
  return bip32.fromPublicKey(
    Buffer.from(params.publicKey.replace(/^0x/i, ''), 'hex'),
    Buffer.from(params.chainCode.replace(/^0x/i, ''), 'hex'),
    params.network
  )
}

type MetaAccount = {
  chainId?: number
  network?: number
  note?: string
  publicKey?: string
  source?: string
  xpub?: string
  xpubPublicKey?: string
  xpubChainCode?: string
}

export function parseWalletMetaAccounts(hardwareMeta: string): MetaAccount[] {
  try {
    const parsed = JSON.parse(hardwareMeta || '{}') as { accounts?: MetaAccount[] }
    return Array.isArray(parsed.accounts) ? parsed.accounts : []
  } catch {
    return []
  }
}

export function findMetaAccount(
  hardwareMeta: string,
  chainId: number,
  network: number,
  note: string
): MetaAccount | null {
  const accounts = parseWalletMetaAccounts(hardwareMeta)
  return (
    accounts.find(
      (row) =>
        Number(row.chainId) === Number(chainId) &&
        Number(row.network) === Number(network) &&
        String(row.note || '') === String(note || '')
    ) ||
    accounts.find(
      (row) => Number(row.chainId) === Number(chainId) && Number(row.network) === Number(network)
    ) ||
    null
  )
}

export function canDeriveHdInvoiceFromMeta(params: {
  kind: string
  hardwareMeta: string
  chainId: number
  network: number
  note: string
}): boolean {
  if (params.kind === WALLET_KIND.Hd) return false
  if (
    params.chainId !== CHAINS.BITCOIN &&
    params.chainId !== CHAINS.LITECOIN &&
    params.chainId !== CHAINS.BITCOINCASH
  ) {
    return false
  }
  const account = findMetaAccount(params.hardwareMeta, params.chainId, params.network, params.note)
  if (!account) return false
  if (account.xpub && looksLikeExtendedPublicKey(account.xpub)) return true
  if (account.source && looksLikeExtendedPublicKey(account.source)) return true
  return Boolean(account.xpubPublicKey && account.xpubChainCode)
}

export async function deriveHdInvoiceAddressFromMeta(params: {
  hardwareMeta: string
  chainId: number
  network: number
  note: string
  index: number
}): Promise<{ address: string; note: string }> {
  const account = findMetaAccount(params.hardwareMeta, params.chainId, params.network, params.note)
  if (!account) throw new Error('Watch-only or hardware account metadata is missing')
  const isMainnet = params.network === 1

  if (params.chainId === CHAINS.BITCOINCASH) {
    const xpub = String(account.xpub || account.source || '').trim()
    if (!looksLikeExtendedPublicKey(xpub) && !(account.xpubPublicKey && account.xpubChainCode)) {
      throw new Error('BCH per-invoice addresses need an account xpub')
    }
    const network = BTC.getNetwork(isMainnet)
    const node = account.xpubPublicKey && account.xpubChainCode
      ? accountNodeFromPublicMaterial({
          publicKey: account.xpubPublicKey,
          chainCode: account.xpubChainCode,
          network,
        })
      : accountNodeFromExtendedKey(xpub, network)
    const child = node.depth >= 4 ? node.derive(params.index) : node.derive(1).derive(params.index)
    const pubkey = Buffer.from(child.publicKey)
    const wallet = isMainnet
      ? await WatchWallet.fromPublicKey(pubkey)
      : await TestNetWatchWallet.fromPublicKey(pubkey)
    return { address: String(wallet.cashaddr || ''), note: 'BITCOINCASH' }
  }

  const network =
    params.chainId === CHAINS.LITECOIN ? LTC.getNetwork(isMainnet) : BTC.getNetwork(isMainnet)
  const node =
    account.xpubPublicKey && account.xpubChainCode
      ? accountNodeFromPublicMaterial({
          publicKey: account.xpubPublicKey,
          chainCode: account.xpubChainCode,
          network,
        })
      : accountNodeFromExtendedKey(String(account.xpub || account.source || ''), network)
  const child = node.depth >= 4 ? node.derive(params.index) : node.derive(1).derive(params.index)
  if (params.chainId === CHAINS.LITECOIN) {
    const payment = bitcoin.payments.p2wpkh({
      pubkey: Buffer.from(child.publicKey),
      network,
    })
    if (!payment.address) throw new Error('Failed to derive Litecoin invoice address')
    return { address: payment.address, note: 'LITECOIN' }
  }

  const type = String(params.note || account.note || '').toUpperCase()
  if (type.includes('NESTED')) {
    return {
      address: (() => {
        const payment = bitcoin.payments.p2sh({
          redeem: bitcoin.payments.p2wpkh({ pubkey: Buffer.from(child.publicKey), network }),
          network,
        })
        if (!payment.address) throw new Error('Failed to derive nested invoice address')
        return payment.address
      })(),
      note: BTCTYPE.NESTEDSEGWIT,
    }
  }
  if (type.includes('TAPROOT') || type.includes('P2TR')) {
    return {
      address: (() => {
        const payment = bitcoin.payments.p2tr({
          internalPubkey: Buffer.from(child.publicKey).subarray(1, 33),
          network,
        })
        if (!payment.address) throw new Error('Failed to derive taproot invoice address')
        return payment.address
      })(),
      note: BTCTYPE.TAPROOT,
    }
  }
  if (type.includes('LEGACY') || type.includes('P2PKH')) {
    return {
      address: (() => {
        const payment = bitcoin.payments.p2pkh({
          pubkey: Buffer.from(child.publicKey),
          network,
        })
        if (!payment.address) throw new Error('Failed to derive legacy invoice address')
        return payment.address
      })(),
      note: BTCTYPE.LEGACY,
    }
  }
  return {
    address: (() => {
      const payment = bitcoin.payments.p2wpkh({
        pubkey: Buffer.from(child.publicKey),
        network,
      })
      if (!payment.address) throw new Error('Failed to derive invoice address')
      return payment.address
    })(),
    note: BTCTYPE.NATIVESEGWIT,
  }
}

export function hardwareAccountXpubPath(path: string): string {
  return String(path || '').replace(/\/0\/0$/, '')
}
