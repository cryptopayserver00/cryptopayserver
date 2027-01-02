import { describe, expect, it } from 'vitest'
import { HDKey } from 'ethereum-cryptography/hdkey.js'
import { ethers } from 'ethers'
import BIP32Factory from 'bip32'
import * as ecc from 'tiny-secp256k1'
import * as bitcoin from 'bitcoinjs-lib'
import { CHAINS } from '../src/packages/constants/blockchain/chain'
import {
  bitcoinAddressFromPublicKey,
  ethereumAddressFromPublicKey,
  expectedHardwareAccounts,
  validateHardwareAccounts,
} from '../src/lib/wallet/hardware'
import { isHardwareWalletKind, normalizeHardwareVendor } from '../src/lib/wallet/kinds'

const bip32 = BIP32Factory(ecc)
const seed = Buffer.from('11'.repeat(64), 'hex')

function btcAccount(note: string, path: string, network: 1 | 2) {
  const node = bip32.fromSeed(seed, network === 1 ? bitcoin.networks.bitcoin : bitcoin.networks.testnet)
  const child = node.derivePath(path)
  const publicKey = Buffer.from(child.publicKey).toString('hex')
  return {
    chain_id: CHAINS.BITCOIN,
    network,
    note,
    path,
    public_key: publicKey,
    address: bitcoinAddressFromPublicKey(network === 1, note, publicKey),
  }
}

function ethAccount(network: 1 | 2) {
  const path = `m/44'/60'/0'/0/0`
  const hdkey = HDKey.fromMasterSeed(Uint8Array.from(seed)).derive(path)
  const publicKey = Buffer.from(hdkey.publicKey as Uint8Array).toString('hex')
  const privateKey = Buffer.from(hdkey.privateKey as Uint8Array).toString('hex')
  return {
    chain_id: CHAINS.ETHEREUM,
    network,
    note: 'ETHEREUM',
    path,
    public_key: publicKey,
    address: new ethers.Wallet(privateKey).address,
  }
}

function validAccounts() {
  return expectedHardwareAccounts().map((spec) =>
    spec.chainId === CHAINS.ETHEREUM
      ? ethAccount(spec.network)
      : btcAccount(spec.note, spec.path, spec.network)
  )
}

describe('hardware wallet receive-only helpers', () => {
  it('expects Bitcoin address types plus Ethereum on both networks', () => {
    const specs = expectedHardwareAccounts()
    expect(specs).toHaveLength(10)
    expect(specs.filter((item) => item.chainId === CHAINS.BITCOIN)).toHaveLength(8)
    expect(specs.some((item) => item.note === 'NATIVESEGWIT' && item.path === `m/84'/0'/0'/0/0`)).toBe(
      true
    )
  })

  it('derives the same Ethereum address from a compressed public key', () => {
    const account = ethAccount(1)
    expect(ethereumAddressFromPublicKey(account.public_key).toLowerCase()).toBe(
      account.address.toLowerCase()
    )
  })

  it('accepts a complete public-key payload and rejects a mismatched address', () => {
    const accounts = validAccounts()
    expect(validateHardwareAccounts(accounts)).toHaveLength(10)

    const tampered = accounts.map((item, index) =>
      index === 0 ? { ...item, address: accounts[1]!.address } : item
    )
    expect(() => validateHardwareAccounts(tampered)).toThrow(/does not match/)
  })

  it('normalizes wallet kind and vendor', () => {
    expect(isHardwareWalletKind('hardware')).toBe(true)
    expect(isHardwareWalletKind('hd')).toBe(false)
    expect(normalizeHardwareVendor('Ledger')).toBe('ledger')
    expect(normalizeHardwareVendor('coldcard')).toBeNull()
  })
})
