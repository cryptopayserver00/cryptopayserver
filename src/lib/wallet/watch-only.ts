import { createHash } from 'crypto'
import bs58 from 'bs58'
import BIP32Factory from 'bip32'
import * as bitcoin from 'bitcoinjs-lib'
import * as ecc from 'tiny-secp256k1'
import { ethers } from 'ethers'
import { TronWeb } from 'tronweb'
import { PublicKey } from '@solana/web3.js'
import { Address, WalletContractV4 } from '@ton/ton'
import { deriveAddress, isValidClassicAddress } from 'xrpl'
import { TestNetWallet, TestNetWatchWallet, Wallet as BchWallet, WatchWallet } from 'mainnet-js'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import {
  WATCH_ONLY_CHAINS,
  WATCH_ONLY_MODE,
  type WatchOnlyChainSpec,
  type WatchOnlyMode,
} from '@/lib/wallet/watch-only-chains'

bitcoin.initEccLib(ecc)

const bip32 = BIP32Factory(ecc)

export type WatchOnlyEntryInput = {
  chainId: number
  value: string
  note?: string
}

export type WatchOnlyAccount = {
  chainId: number
  network: 1 | 2
  note: string
  address: string
  publicKey: string
  source: string
}

const BTC_NOTES = ['NATIVESEGWIT', 'NESTEDSEGWIT', 'TAPROOT', 'LEGACY'] as const
type BtcNote = (typeof BTC_NOTES)[number]

export { WATCH_ONLY_CHAINS, WATCH_ONLY_MODE }
export type { WatchOnlyChainSpec, WatchOnlyMode }

const XPUB_VERSIONS: Record<string, { version: number; note?: BtcNote; testnet?: boolean }> = {
  xpub: { version: 0x0488b21e },
  ypub: { version: 0x049d7cb2, note: 'NESTEDSEGWIT' },
  zpub: { version: 0x04b24746, note: 'NATIVESEGWIT' },
  Ypub: { version: 0x0295b43f, note: 'NESTEDSEGWIT' },
  Zpub: { version: 0x02aa7ed3, note: 'NATIVESEGWIT' },
  tpub: { version: 0x043587cf, testnet: true },
  upub: { version: 0x044a5262, note: 'NESTEDSEGWIT', testnet: true },
  vpub: { version: 0x045f1cf6, note: 'NATIVESEGWIT', testnet: true },
  Upub: { version: 0x024289ef, note: 'NESTEDSEGWIT', testnet: true },
  Vpub: { version: 0x02575483, note: 'NATIVESEGWIT', testnet: true },
  Ltub: { version: 0x019da462 },
  Mtub: { version: 0x01b26ef6, note: 'NATIVESEGWIT' },
}

function normalizeHex(value: string): string {
  return String(value || '')
    .trim()
    .replace(/^0x/i, '')
    .toLowerCase()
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

function litecoinNetwork(isMainnet: boolean): bitcoin.Network {
  return isMainnet
    ? {
        messagePrefix: '\x19Litecoin Signed Message:\n',
        bech32: 'ltc',
        bip32: { public: 0x019da462, private: 0x019d9cfe },
        pubKeyHash: 0x30,
        scriptHash: 0x32,
        wif: 0xb0,
      }
    : {
        messagePrefix: '\x19Litecoin Signed Message:\n',
        bech32: 'tltc',
        bip32: { public: 0x043587cf, private: 0x04358394 },
        pubKeyHash: 0x6f,
        scriptHash: 0x3a,
        wif: 0xef,
      }
}

function bitcoinNetwork(isMainnet: boolean): bitcoin.Network {
  return isMainnet ? bitcoin.networks.bitcoin : bitcoin.networks.testnet
}

function specByChainId(chainId: number): WatchOnlyChainSpec {
  const spec = WATCH_ONLY_CHAINS.find((item) => item.chainId === chainId)
  if (!spec) throw new Error(`Unsupported watch-only chain ${chainId}`)
  return spec
}

export function normalizeWatchOnlyMode(raw: unknown): WatchOnlyMode {
  const mode = String(raw || '').trim().toLowerCase()
  if (mode === WATCH_ONLY_MODE.Xpub) return WATCH_ONLY_MODE.Xpub
  return WATCH_ONLY_MODE.Address
}

function isHex(value: string, lengths: number[]): boolean {
  const hex = normalizeHex(value)
  return lengths.includes(hex.length) && /^[0-9a-f]+$/.test(hex)
}

function compressedPubkey(bytes: Buffer | Uint8Array): Buffer {
  const buf = Buffer.from(bytes)
  if (buf.length === 33) return buf
  if (buf.length === 65 && buf[0] === 0x04) {
    const prefix = buf[64] % 2 === 0 ? 0x02 : 0x03
    return Buffer.concat([Buffer.from([prefix]), buf.subarray(1, 33)])
  }
  throw new Error('Public key must be compressed or uncompressed secp256k1 hex')
}

function parseSecpPublicKey(value: string): Buffer | null {
  if (isHex(value, [66, 130])) {
    return compressedPubkey(Buffer.from(normalizeHex(value), 'hex'))
  }
  return null
}

function convertExtendedKey(value: string, targetVersion: number): { xpub: string; prefix: string; note?: BtcNote; testnet?: boolean } {
  const trimmed = value.trim()
  const prefix = trimmed.slice(0, 4)
  const meta = XPUB_VERSIONS[prefix] || XPUB_VERSIONS[trimmed.slice(0, 4)]
  const payload = Buffer.from(decodeBase58Check(trimmed))
  if (payload.length !== 78) throw new Error('Invalid extended public key length')
  if (payload[45] === 0) {
    throw new Error('Paste an extended public key or public address, not a private key')
  }
  payload.writeUInt32BE(targetVersion, 0)
  return {
    xpub: encodeBase58Check(payload),
    prefix,
    note: meta?.note,
    testnet: meta?.testnet,
  }
}

function receivePublicKeyFromNode(node: ReturnType<typeof bip32.fromBase58>): Buffer {
  if (node.depth >= 5) return Buffer.from(node.publicKey)
  if (node.depth === 4) return Buffer.from(node.derive(0).publicKey)
  return Buffer.from(node.derive(0).derive(0).publicKey)
}

function secpPubkeyFromXpub(opts: {
  value: string
  isMainnet: boolean
  network: bitcoin.Network
}): { publicKey: Buffer; inferredNote?: BtcNote } {
  const direct = parseSecpPublicKey(opts.value)
  if (direct) return { publicKey: direct }

  const targetVersion = opts.network.bip32.public
  const converted = convertExtendedKey(opts.value, targetVersion)
  if (converted.testnet === true && opts.isMainnet) {
    throw new Error('This extended public key is for testnet')
  }
  if (converted.testnet === false && !opts.isMainnet && converted.prefix !== 'xpub') {
    throw new Error('This extended public key is for mainnet')
  }
  const node = bip32.fromBase58(converted.xpub, opts.network)
  return {
    publicKey: receivePublicKeyFromNode(node),
    inferredNote: converted.note,
  }
}

function bitcoinAddressFromPubkey(isMainnet: boolean, note: BtcNote, pubkey: Buffer): string {
  const network = bitcoinNetwork(isMainnet)
  switch (note) {
    case 'NATIVESEGWIT': {
      const payment = bitcoin.payments.p2wpkh({ pubkey, network })
      if (!payment.address) throw new Error('Failed to derive native SegWit address')
      return payment.address
    }
    case 'NESTEDSEGWIT': {
      const payment = bitcoin.payments.p2sh({
        redeem: bitcoin.payments.p2wpkh({ pubkey, network }),
        network,
      })
      if (!payment.address) throw new Error('Failed to derive nested SegWit address')
      return payment.address
    }
    case 'TAPROOT': {
      const payment = bitcoin.payments.p2tr({
        internalPubkey: pubkey.subarray(1, 33),
        network,
      })
      if (!payment.address) throw new Error('Failed to derive Taproot address')
      return payment.address
    }
    case 'LEGACY': {
      const payment = bitcoin.payments.p2pkh({ pubkey, network })
      if (!payment.address) throw new Error('Failed to derive legacy address')
      return payment.address
    }
    default:
      throw new Error(`Unsupported Bitcoin address type ${note}`)
  }
}

function litecoinAddressFromPubkey(isMainnet: boolean, pubkey: Buffer): string {
  const payment = bitcoin.payments.p2wpkh({ pubkey, network: litecoinNetwork(isMainnet) })
  if (!payment.address) throw new Error('Failed to derive Litecoin address')
  return payment.address
}

function noteFromBitcoinAddress(address: string): BtcNote {
  const value = address.trim().toLowerCase()
  if (value.startsWith('bc1p') || value.startsWith('tb1p')) return 'TAPROOT'
  if (value.startsWith('bc1q') || value.startsWith('tb1q')) return 'NATIVESEGWIT'
  if (value.startsWith('3') || value.startsWith('2')) return 'NESTEDSEGWIT'
  return 'LEGACY'
}

function normalizeBtcNote(raw: unknown, fallback: BtcNote): BtcNote {
  const note = String(raw || '').trim().toUpperCase()
  if ((BTC_NOTES as readonly string[]).includes(note)) return note as BtcNote
  return fallback
}

function tronAddressFromPubkey(pubkey: Buffer): string {
  const ethAddress = ethers.computeAddress(`0x${pubkey.toString('hex')}`)
  return TronWeb.address.fromHex(`41${ethAddress.slice(2)}`) as string
}

function ethereumAddressFromPubkey(pubkey: Buffer): string {
  return ethers.getAddress(ethers.computeAddress(`0x${pubkey.toString('hex')}`))
}

async function bchAddressFromPubkey(isMainnet: boolean, pubkey: Buffer): Promise<string> {
  const wallet = isMainnet
    ? await WatchWallet.fromPublicKey(pubkey)
    : await TestNetWatchWallet.fromPublicKey(pubkey)
  const address = String(wallet.cashaddr || '').trim()
  if (!address) throw new Error('Failed to derive Bitcoin Cash address')
  return address
}

function tonAddressFromPublicKey(isMainnet: boolean, publicKey: Buffer): string {
  if (publicKey.length !== 32) throw new Error('TON public key must be 32-byte hex')
  const wallet = WalletContractV4.create({ publicKey, workchain: 0 })
  return wallet.address.toString({
    urlSafe: true,
    bounceable: false,
    testOnly: !isMainnet,
  })
}

function tonAddressForNetwork(address: string, isMainnet: boolean): string {
  const parsed = Address.parse(address)
  return parsed.toString({
    urlSafe: true,
    bounceable: false,
    testOnly: !isMainnet,
  })
}

function xrpAddressFromPublicKey(value: string): string {
  const hex = normalizeHex(value)
  if (hex.length !== 66 && hex.length !== 64) {
    throw new Error('XRP public key must be 32- or 33-byte hex')
  }
  return deriveAddress(hex.toUpperCase())
}

function solanaAddressFromValue(value: string): { address: string; publicKey: string } {
  const trimmed = value.trim()
  if (isHex(trimmed, [64])) {
    const key = new PublicKey(Buffer.from(normalizeHex(trimmed), 'hex'))
    return { address: key.toBase58(), publicKey: key.toBase58() }
  }
  const key = new PublicKey(trimmed)
  return { address: key.toBase58(), publicKey: key.toBase58() }
}

async function validateAddress(chainId: number, isMainnet: boolean, address: string): Promise<boolean> {
  const addr = String(address || '').trim()
  if (!addr) return false
  try {
    switch (chainId) {
      case CHAINS.BITCOIN:
        bitcoin.address.toOutputScript(addr, bitcoinNetwork(isMainnet))
        return true
      case CHAINS.LITECOIN:
        bitcoin.address.toOutputScript(addr, litecoinNetwork(isMainnet))
        return true
      case CHAINS.XRP:
        return isValidClassicAddress(addr)
      case CHAINS.BITCOINCASH: {
        if (isMainnet) await BchWallet.watchOnly(addr)
        else await TestNetWallet.watchOnly(addr)
        return true
      }
      case CHAINS.ETHEREUM:
        return ethers.isAddress(addr)
      case CHAINS.TRON:
        return Boolean(TronWeb.isAddress(addr))
      case CHAINS.SOLANA:
        new PublicKey(addr)
        return true
      case CHAINS.TON:
        Address.parse(addr)
        return true
      default:
        return false
    }
  } catch {
    return false
  }
}

async function resolveAddressEntry(opts: {
  spec: WatchOnlyChainSpec
  isMainnet: boolean
  value: string
}): Promise<{ address: string; note: string; publicKey: string }> {
  const address = opts.value.trim()
  const ok = await validateAddress(opts.spec.chainId, opts.isMainnet, address)
  if (!ok) throw new Error(`Invalid ${opts.spec.label} address`)

  if (opts.spec.key === 'bitcoin') {
    return { address, note: noteFromBitcoinAddress(address), publicKey: '' }
  }
  if (opts.spec.key === 'ethereum') {
    return { address: ethers.getAddress(address), note: opts.spec.note, publicKey: '' }
  }
  if (opts.spec.key === 'solana') {
    const parsed = solanaAddressFromValue(address)
    return { address: parsed.address, note: opts.spec.note, publicKey: parsed.publicKey }
  }
  return { address, note: opts.spec.note, publicKey: '' }
}

async function resolveXpubEntry(opts: {
  spec: WatchOnlyChainSpec
  isMainnet: boolean
  value: string
  note?: string
}): Promise<{ address: string; note: string; publicKey: string }> {
  const value = opts.value.trim()
  if (!value) throw new Error(`Missing ${opts.spec.label} public key`)

  switch (opts.spec.key) {
    case 'bitcoin': {
      const parsed = secpPubkeyFromXpub({
        value,
        isMainnet: opts.isMainnet,
        network: bitcoinNetwork(opts.isMainnet),
      })
      const note = parsed.inferredNote || normalizeBtcNote(opts.note, 'NATIVESEGWIT')
      return {
        address: bitcoinAddressFromPubkey(opts.isMainnet, note, parsed.publicKey),
        note,
        publicKey: parsed.publicKey.toString('hex'),
      }
    }
    case 'litecoin': {
      const parsed = secpPubkeyFromXpub({
        value,
        isMainnet: opts.isMainnet,
        network: litecoinNetwork(opts.isMainnet),
      })
      return {
        address: litecoinAddressFromPubkey(opts.isMainnet, parsed.publicKey),
        note: 'LITECOIN',
        publicKey: parsed.publicKey.toString('hex'),
      }
    }
    case 'bitcoincash': {
      const parsed = secpPubkeyFromXpub({
        value,
        isMainnet: opts.isMainnet,
        network: bitcoinNetwork(opts.isMainnet),
      })
      return {
        address: await bchAddressFromPubkey(opts.isMainnet, parsed.publicKey),
        note: 'BITCOINCASH',
        publicKey: parsed.publicKey.toString('hex'),
      }
    }
    case 'ethereum': {
      const parsed = secpPubkeyFromXpub({
        value,
        isMainnet: true,
        network: bitcoin.networks.bitcoin,
      })
      return {
        address: ethereumAddressFromPubkey(parsed.publicKey),
        note: 'ETHEREUM',
        publicKey: parsed.publicKey.toString('hex'),
      }
    }
    case 'tron': {
      const parsed = secpPubkeyFromXpub({
        value,
        isMainnet: true,
        network: bitcoin.networks.bitcoin,
      })
      return {
        address: tronAddressFromPubkey(parsed.publicKey),
        note: 'TRON',
        publicKey: parsed.publicKey.toString('hex'),
      }
    }
    case 'xrp': {
      if (await validateAddress(CHAINS.XRP, opts.isMainnet, value)) {
        return { address: value, note: 'XRP', publicKey: '' }
      }
      const address = xrpAddressFromPublicKey(value)
      if (!(await validateAddress(CHAINS.XRP, opts.isMainnet, address))) {
        throw new Error('Invalid XRP public key')
      }
      return { address, note: 'XRP', publicKey: normalizeHex(value) }
    }
    case 'solana': {
      const parsed = solanaAddressFromValue(value)
      return { address: parsed.address, note: 'SOLANA', publicKey: parsed.publicKey }
    }
    case 'ton': {
      if (isHex(value, [64])) {
        const publicKey = Buffer.from(normalizeHex(value), 'hex')
        return {
          address: tonAddressFromPublicKey(opts.isMainnet, publicKey),
          note: 'TON',
          publicKey: publicKey.toString('hex'),
        }
      }
      if (await validateAddress(CHAINS.TON, opts.isMainnet, value)) {
        return { address: tonAddressForNetwork(value, opts.isMainnet), note: 'TON', publicKey: '' }
      }
      throw new Error('TON xpub mode expects a 32-byte public key or a TON address')
    }
    default:
      throw new Error(`Unsupported watch-only chain ${opts.spec.label}`)
  }
}

function expandAccountNetworks(opts: {
  spec: WatchOnlyChainSpec
  network: 1 | 2
  account: { address: string; note: string; publicKey: string }
  source: string
}): WatchOnlyAccount[] {
  const primary: WatchOnlyAccount = {
    chainId: opts.spec.chainId,
    network: opts.network,
    note: opts.account.note,
    address: opts.account.address,
    publicKey: opts.account.publicKey,
    source: opts.source,
  }

  if (opts.spec.key === 'ton') {
    const otherNetwork: 1 | 2 = opts.network === 1 ? 2 : 1
    const otherAddress = opts.account.publicKey
      ? tonAddressFromPublicKey(otherNetwork === 1, Buffer.from(opts.account.publicKey, 'hex'))
      : tonAddressForNetwork(opts.account.address, otherNetwork === 1)
    return [
      primary,
      {
        ...primary,
        network: otherNetwork,
        address: otherAddress,
      },
    ]
  }

  if (!opts.spec.networkAgnostic) return [primary]

  const otherNetwork: 1 | 2 = opts.network === 1 ? 2 : 1
  return [primary, { ...primary, network: otherNetwork }]
}

export async function resolveWatchOnlyAccounts(opts: {
  mode: WatchOnlyMode
  network: number
  entries: unknown
}): Promise<WatchOnlyAccount[]> {
  const network = Number(opts.network) === 2 ? 2 : 1
  const isMainnet = network === 1
  if (!Array.isArray(opts.entries)) {
    throw new Error('Watch-only entries are required')
  }

  const seen = new Set<number>()
  const accounts: WatchOnlyAccount[] = []

  for (const raw of opts.entries) {
    const chainId = Number(raw?.chain_id ?? raw?.chainId)
    const value = String(raw?.value ?? raw?.address ?? raw?.xpub ?? '').trim()
    if (!value) continue
    const spec = specByChainId(chainId)
    if (seen.has(spec.chainId)) {
      throw new Error(`Duplicate ${spec.label} entry`)
    }
    seen.add(spec.chainId)

    const resolved =
      opts.mode === WATCH_ONLY_MODE.Xpub
        ? await resolveXpubEntry({
            spec,
            isMainnet,
            value,
            note: raw?.note,
          })
        : await resolveAddressEntry({ spec, isMainnet, value })

    accounts.push(
      ...expandAccountNetworks({
        spec,
        network,
        account: resolved,
        source: value,
      })
    )
  }

  if (accounts.length === 0) {
    throw new Error('Add at least one public address or xpub')
  }

  return accounts
}

export function watchOnlyMetaJson(opts: {
  mode: WatchOnlyMode
  network: number
  accounts: WatchOnlyAccount[]
}): string {
  return JSON.stringify({
    receiveOnly: true,
    mode: opts.mode,
    network: opts.network,
    accounts: opts.accounts.map((account) => ({
      chainId: account.chainId,
      network: account.network,
      note: account.note,
      address: account.address,
      publicKey: account.publicKey,
      source: account.source,
    })),
  })
}

export function watchOnlyChainSpecs() {
  return WATCH_ONLY_CHAINS.map((spec) => ({
    key: spec.key,
    chainId: spec.chainId,
    label: spec.label,
    note: spec.note,
  }))
}
