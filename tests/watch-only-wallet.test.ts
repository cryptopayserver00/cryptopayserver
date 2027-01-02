import { describe, expect, it } from 'vitest'
import { HDKey } from 'ethereum-cryptography/hdkey.js'
import BIP32Factory from 'bip32'
import * as ecc from 'tiny-secp256k1'
import * as bitcoin from 'bitcoinjs-lib'
import { Keypair } from '@solana/web3.js'
import { mnemonicNew, mnemonicToPrivateKey } from '@ton/crypto'
import { Wallet as XrpWallet } from 'xrpl'
import { CHAINS } from '../src/packages/constants/blockchain/chain'
import { isReceiveOnlyWalletKind, isWatchOnlyWalletKind } from '../src/lib/wallet/kinds'
import { resolveWatchOnlyAccounts } from '../src/lib/wallet/watch-only'

bitcoin.initEccLib(ecc)
const bip32 = BIP32Factory(ecc)
const seed = Buffer.from('11'.repeat(64), 'hex')

function litecoinNetwork(): bitcoin.Network {
  return {
    messagePrefix: '\x19Litecoin Signed Message:\n',
    bech32: 'ltc',
    bip32: { public: 0x019da462, private: 0x019d9cfe },
    pubKeyHash: 0x30,
    scriptHash: 0x32,
    wif: 0xb0,
  }
}

describe('watch-only wallet kinds', () => {
  it('treats hardware and watch-only as receive-only', () => {
    expect(isWatchOnlyWalletKind('watch_only')).toBe(true)
    expect(isReceiveOnlyWalletKind('watch_only')).toBe(true)
    expect(isReceiveOnlyWalletKind('hardware')).toBe(true)
    expect(isReceiveOnlyWalletKind('hd')).toBe(false)
  })
})

describe('watch-only address mode', () => {
  it('accepts public addresses across remaining CPS chains', async () => {
    const btcNode = bip32.fromSeed(seed, bitcoin.networks.bitcoin).derivePath(`m/84'/0'/0'/0/0`)
    const btcAddress = bitcoin.payments.p2wpkh({
      pubkey: Buffer.from(btcNode.publicKey),
      network: bitcoin.networks.bitcoin,
    }).address as string

    const ltcNode = bip32.fromSeed(seed, litecoinNetwork()).derivePath(`m/84'/0'/0'/0/0`)
    const ltcAddress = bitcoin.payments.p2wpkh({
      pubkey: Buffer.from(ltcNode.publicKey),
      network: litecoinNetwork(),
    }).address as string

    const eth = HDKey.fromMasterSeed(Uint8Array.from(seed)).derive(`m/44'/60'/0'/0/0`)
    const ethAddress = (await import('ethers')).ethers.computeAddress(
      `0x${Buffer.from(eth.publicKey as Uint8Array).toString('hex')}`
    )

    const tronHd = HDKey.fromMasterSeed(Uint8Array.from(seed)).derive(`m/44'/195'/0'/0/0`)
    const { TronWeb } = await import('tronweb')
    const tronAddress = TronWeb.address.fromPrivateKey(
      Buffer.from(tronHd.privateKey as Uint8Array).toString('hex')
    ) as string

    const sol = Keypair.fromSeed(Uint8Array.from(seed).slice(0, 32))
    const xrp = XrpWallet.generate()
    const tonMnemonic = await mnemonicNew()
    const tonKeys = await mnemonicToPrivateKey(tonMnemonic)
    const { WalletContractV4 } = await import('@ton/ton')
    const tonAddress = WalletContractV4.create({
      publicKey: tonKeys.publicKey,
      workchain: 0,
    }).address.toString({ urlSafe: true, bounceable: false, testOnly: false })

    const { WatchWallet } = await import('mainnet-js')
    const bchHd = bip32.fromSeed(seed, bitcoin.networks.bitcoin).derivePath(`m/44'/1'/145'/0/0`)
    const bchWallet = await WatchWallet.fromPublicKey(Buffer.from(bchHd.publicKey))

    const accounts = await resolveWatchOnlyAccounts({
      mode: 'address',
      network: 1,
      entries: [
        { chain_id: CHAINS.BITCOIN, value: btcAddress },
        { chain_id: CHAINS.LITECOIN, value: ltcAddress },
        { chain_id: CHAINS.XRP, value: xrp.classicAddress },
        { chain_id: CHAINS.BITCOINCASH, value: bchWallet.cashaddr },
        { chain_id: CHAINS.ETHEREUM, value: ethAddress },
        { chain_id: CHAINS.TRON, value: tronAddress },
        { chain_id: CHAINS.SOLANA, value: sol.publicKey.toBase58() },
        { chain_id: CHAINS.TON, value: tonAddress },
      ],
    })

    const mainnet = accounts.filter((account) => account.network === 1)
    expect(mainnet.map((account) => account.chainId).sort((a, b) => a - b)).toEqual(
      [
        CHAINS.ETHEREUM,
        CHAINS.BITCOIN,
        CHAINS.LITECOIN,
        CHAINS.XRP,
        CHAINS.BITCOINCASH,
        CHAINS.SOLANA,
        CHAINS.TRON,
        CHAINS.TON,
      ].sort((a, b) => a - b)
    )
    expect(mainnet.find((account) => account.chainId === CHAINS.BITCOIN)?.address).toBe(btcAddress)
    expect(mainnet.find((account) => account.chainId === CHAINS.ETHEREUM)?.address.toLowerCase()).toBe(
      ethAddress.toLowerCase()
    )
  })
})

describe('watch-only xpub mode', () => {
  it('rejects extended private keys', async () => {
    const xprv = bip32.fromSeed(seed, bitcoin.networks.bitcoin).derivePath(`m/84'/0'/0'`).toBase58()
    await expect(
      resolveWatchOnlyAccounts({
        mode: 'xpub',
        network: 1,
        entries: [{ chain_id: CHAINS.BITCOIN, value: xprv }],
      })
    ).rejects.toThrow(/private key/)
  })

  it('derives the same receive addresses CPS HD wallets use', async () => {
    const btcAccount = bip32.fromSeed(seed, bitcoin.networks.bitcoin).derivePath(`m/84'/0'/0'`)
    const btcChild = btcAccount.derive(0).derive(0)
    const expectedBtc = bitcoin.payments.p2wpkh({
      pubkey: Buffer.from(btcChild.publicKey),
      network: bitcoin.networks.bitcoin,
    }).address

    const ltcAccount = bip32.fromSeed(seed, litecoinNetwork()).derivePath(`m/84'/0'/0'`)
    const expectedLtc = bitcoin.payments.p2wpkh({
      pubkey: Buffer.from(ltcAccount.derive(0).derive(0).publicKey),
      network: litecoinNetwork(),
    }).address

    const ethAccount = HDKey.fromMasterSeed(Uint8Array.from(seed)).derive(`m/44'/60'/0'`)
    const ethChild = ethAccount.deriveChild(0).deriveChild(0)
    const { ethers } = await import('ethers')
    const expectedEth = ethers.computeAddress(
      `0x${Buffer.from(ethChild.publicKey as Uint8Array).toString('hex')}`
    )

    const tronAccount = HDKey.fromMasterSeed(Uint8Array.from(seed)).derive(`m/44'/195'/0'`)
    const tronChild = tronAccount.deriveChild(0).deriveChild(0)
    const { TronWeb } = await import('tronweb')
    const expectedTron = TronWeb.address.fromPrivateKey(
      Buffer.from(tronChild.privateKey as Uint8Array).toString('hex')
    )

    const bchAccount = bip32.fromSeed(seed, bitcoin.networks.bitcoin).derivePath(`m/44'/1'/145'`)
    const { WatchWallet } = await import('mainnet-js')
    const expectedBch = (
      await WatchWallet.fromPublicKey(Buffer.from(bchAccount.derive(0).derive(0).publicKey))
    ).cashaddr

    const sol = Keypair.fromSeed(Uint8Array.from(seed).slice(0, 32))
    const xrp = XrpWallet.generate()
    const tonMnemonic = await mnemonicNew()
    const tonKeys = await mnemonicToPrivateKey(tonMnemonic)
    const { WalletContractV4 } = await import('@ton/ton')
    const expectedTon = WalletContractV4.create({
      publicKey: tonKeys.publicKey,
      workchain: 0,
    }).address.toString({ urlSafe: true, bounceable: false, testOnly: false })

    const accounts = await resolveWatchOnlyAccounts({
      mode: 'xpub',
      network: 1,
      entries: [
        { chain_id: CHAINS.BITCOIN, value: btcAccount.neutered().toBase58(), note: 'NATIVESEGWIT' },
        { chain_id: CHAINS.LITECOIN, value: ltcAccount.neutered().toBase58() },
        { chain_id: CHAINS.XRP, value: xrp.publicKey },
        { chain_id: CHAINS.BITCOINCASH, value: bchAccount.neutered().toBase58() },

        { chain_id: CHAINS.ETHEREUM, value: ethAccount.publicExtendedKey },
        { chain_id: CHAINS.TRON, value: tronAccount.publicExtendedKey },
        { chain_id: CHAINS.SOLANA, value: sol.publicKey.toBase58() },
        { chain_id: CHAINS.TON, value: Buffer.from(tonKeys.publicKey).toString('hex') },
      ],
    })

    const byChain = Object.fromEntries(
      accounts.filter((account) => account.network === 1).map((account) => [account.chainId, account.address])
    )
    expect(byChain[CHAINS.BITCOIN]).toBe(expectedBtc)
    expect(byChain[CHAINS.LITECOIN]).toBe(expectedLtc)
    expect(byChain[CHAINS.ETHEREUM].toLowerCase()).toBe(expectedEth.toLowerCase())
    expect(byChain[CHAINS.TRON]).toBe(expectedTron)
    expect(byChain[CHAINS.BITCOINCASH]).toBe(expectedBch)
    expect(byChain[CHAINS.SOLANA]).toBe(sol.publicKey.toBase58())
    expect(byChain[CHAINS.XRP]).toBe(xrp.classicAddress)
    expect(byChain[CHAINS.TON]).toBe(expectedTon)
  })
})
