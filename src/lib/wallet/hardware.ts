import * as bitcoin from 'bitcoinjs-lib'
import * as ecc from 'tiny-secp256k1'
import { ethers } from 'ethers'
import { CHAINS } from '@/packages/constants/blockchain/chain'

bitcoin.initEccLib(ecc)

const BTCTYPE = {
  NATIVESEGWIT: 'NATIVESEGWIT',
  NESTEDSEGWIT: 'NESTEDSEGWIT',
  TAPROOT: 'TAPROOT',
  LEGACY: 'LEGACY',
} as const

type BtcNote = (typeof BTCTYPE)[keyof typeof BTCTYPE]

function bitcoinNetwork(isMainnet: boolean): bitcoin.Network {
  return isMainnet ? bitcoin.networks.bitcoin : bitcoin.networks.testnet
}

export type HardwareAccountInput = {
  chainId: number
  network: number
  note: string
  path: string
  address: string
  publicKey: string
  xpub?: string
  xpubPublicKey?: string
  xpubChainCode?: string
}

export type HardwareAccountSpec = {
  chainId: number
  network: 1 | 2
  note: string
  path: string
}

const BTC_SPECS: Array<{ note: BtcNote; purpose: number; format: 'legacy' | 'p2sh' | 'bech32' | 'bech32m' }> =
  [
    { note: BTCTYPE.NATIVESEGWIT, purpose: 84, format: 'bech32' },
    { note: BTCTYPE.NESTEDSEGWIT, purpose: 49, format: 'p2sh' },
    { note: BTCTYPE.TAPROOT, purpose: 86, format: 'bech32m' },
    { note: BTCTYPE.LEGACY, purpose: 44, format: 'legacy' },
  ]

export function hardwareDerivationPath(opts: {
  chainId: number
  network: number
  note: string
}): string {
  if (opts.chainId === CHAINS.ETHEREUM) {
    return `m/44'/60'/0'/0/0`
  }
  const spec = BTC_SPECS.find((item) => item.note === opts.note)
  if (!spec) {
    throw new Error(`Unsupported Bitcoin address type ${opts.note}`)
  }
  const coinType = opts.network === 1 ? 0 : 1
  return `m/${spec.purpose}'/${coinType}'/0'/0/0`
}

export function expectedHardwareAccounts(): HardwareAccountSpec[] {
  const accounts: HardwareAccountSpec[] = []
  for (const network of [1, 2] as const) {
    for (const spec of BTC_SPECS) {
      accounts.push({
        chainId: CHAINS.BITCOIN,
        network,
        note: spec.note,
        path: hardwareDerivationPath({
          chainId: CHAINS.BITCOIN,
          network,
          note: spec.note,
        }),
      })
    }
    accounts.push({
      chainId: CHAINS.ETHEREUM,
      network,
      note: 'ETHEREUM',
      path: hardwareDerivationPath({
        chainId: CHAINS.ETHEREUM,
        network,
        note: 'ETHEREUM',
      }),
    })
  }
  return accounts
}

export function bitcoinAddressFormat(note: string): 'legacy' | 'p2sh' | 'bech32' | 'bech32m' {
  const spec = BTC_SPECS.find((item) => item.note === note)
  if (!spec) throw new Error(`Unsupported Bitcoin address type ${note}`)
  return spec.format
}

function normalizeHex(value: string): string {
  return String(value || '')
    .trim()
    .replace(/^0x/i, '')
    .toLowerCase()
}

function accountKey(account: { chainId: number; network: number; note: string }): string {
  return `${account.chainId}:${account.network}:${account.note}`
}

export function bitcoinAddressFromPublicKey(
  isMainnet: boolean,
  note: string,
  publicKeyHex: string
): string {
  const pubkey = Buffer.from(normalizeHex(publicKeyHex), 'hex')
  if (pubkey.length !== 33) {
    throw new Error('Bitcoin public key must be 33-byte compressed hex')
  }
  const network = bitcoinNetwork(isMainnet)
  switch (note) {
    case BTCTYPE.NATIVESEGWIT: {
      const payment = bitcoin.payments.p2wpkh({ pubkey, network })
      if (!payment.address) throw new Error('Failed to derive native SegWit address')
      return payment.address
    }
    case BTCTYPE.NESTEDSEGWIT: {
      const payment = bitcoin.payments.p2sh({
        redeem: bitcoin.payments.p2wpkh({ pubkey, network }),
        network,
      })
      if (!payment.address) throw new Error('Failed to derive nested SegWit address')
      return payment.address
    }
    case BTCTYPE.TAPROOT: {
      const payment = bitcoin.payments.p2tr({
        internalPubkey: pubkey.subarray(1, 33),
        network,
      })
      if (!payment.address) throw new Error('Failed to derive Taproot address')
      return payment.address
    }
    case BTCTYPE.LEGACY: {
      const payment = bitcoin.payments.p2pkh({ pubkey, network })
      if (!payment.address) throw new Error('Failed to derive legacy address')
      return payment.address
    }
    default:
      throw new Error(`Unsupported Bitcoin address type ${note}`)
  }
}

export function ethereumAddressFromPublicKey(publicKeyHex: string): string {
  const hex = normalizeHex(publicKeyHex)
  if (hex.length !== 66 && hex.length !== 130) {
    throw new Error('Ethereum public key must be compressed or uncompressed hex')
  }
  return ethers.computeAddress(`0x${hex}`)
}

export function addressesMatch(chainId: number, left: string, right: string): boolean {
  const a = String(left || '').trim()
  const b = String(right || '').trim()
  if (!a || !b) return false
  if (chainId === CHAINS.ETHEREUM) return a.toLowerCase() === b.toLowerCase()
  return a === b
}

export function validateHardwareAccounts(raw: unknown): HardwareAccountInput[] {
  if (!Array.isArray(raw)) {
    throw new Error('Hardware wallet accounts are required')
  }

  const expected = expectedHardwareAccounts()
  const seen = new Set<string>()
  const parsed: HardwareAccountInput[] = []

  for (const item of raw) {
    const chainId = Number(item?.chain_id ?? item?.chainId)
    const network = Number(item?.network)
    const note = String(item?.note || '').trim()
    const path = String(item?.path || '').trim()
    const address = String(item?.address || '').trim()
    const publicKey = normalizeHex(String(item?.public_key ?? item?.publicKey ?? ''))
    const xpub = String(item?.xpub || '').trim()
    const xpubPublicKey = normalizeHex(String(item?.xpub_public_key ?? item?.xpubPublicKey ?? ''))
    const xpubChainCode = normalizeHex(String(item?.xpub_chain_code ?? item?.xpubChainCode ?? ''))

    const spec = expected.find(
      (row) => row.chainId === chainId && row.network === network && row.note === note
    )
    if (!spec) {
      throw new Error('Unsupported hardware wallet account')
    }
    if (path !== spec.path) {
      throw new Error(`Unexpected derivation path for ${note}`)
    }
    if (!address || !publicKey) {
      throw new Error(`Missing address or public key for ${note}`)
    }

    const derived =
      chainId === CHAINS.ETHEREUM
        ? ethereumAddressFromPublicKey(publicKey)
        : bitcoinAddressFromPublicKey(network === 1, note, publicKey)

    if (!addressesMatch(chainId, derived, address)) {
      throw new Error(`Address does not match the public key for ${note}`)
    }

    const key = accountKey(spec)
    if (seen.has(key)) {
      throw new Error(`Duplicate hardware wallet account ${note}`)
    }
    seen.add(key)
    if (chainId === CHAINS.BITCOIN && !xpub && !(xpubPublicKey && xpubChainCode)) {
      throw new Error(`Missing account xpub for ${note}`)
    }

    parsed.push({
      chainId,
      network,
      note,
      path: spec.path,
      address: chainId === CHAINS.ETHEREUM ? ethers.getAddress(address) : address,
      publicKey,
      xpub: xpub || undefined,
      xpubPublicKey: xpubPublicKey || undefined,
      xpubChainCode: xpubChainCode || undefined,
    })
  }

  if (parsed.length !== expected.length) {
    throw new Error('Import Bitcoin and Ethereum addresses for mainnet and testnet')
  }
  for (const spec of expected) {
    if (!seen.has(accountKey(spec))) {
      throw new Error(`Missing ${spec.note} account for network ${spec.network}`)
    }
  }

  // Preserve HD bind order: last Bitcoin row is legacy, matching generated wallets.
  return expected.map((spec) => {
    const found = parsed.find(
      (row) =>
        row.chainId === spec.chainId && row.network === spec.network && row.note === spec.note
    )
    if (!found) throw new Error(`Missing ${spec.note} account`)
    return found
  })
}

export function hardwareMetaJson(opts: {
  vendor: string
  accounts: HardwareAccountInput[]
}): string {
  return JSON.stringify({
    vendor: opts.vendor,
    receiveOnly: true,
    accounts: opts.accounts.map((account) => ({
      chainId: account.chainId,
      network: account.network,
      note: account.note,
      path: account.path,
      address: account.address,
      publicKey: account.publicKey,
      xpub: account.xpub || '',
      xpubPublicKey: account.xpubPublicKey || '',
      xpubChainCode: account.xpubChainCode || '',
    })),
  })
}
