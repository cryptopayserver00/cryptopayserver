import { createHash } from 'crypto'
import * as bitcoin from 'bitcoinjs-lib'
import * as ecc from 'tiny-secp256k1'
import { ECPairFactory } from 'ecpair'
import { Keypair } from '@solana/web3.js'
import { sign as tonSign, keyPairFromSecretKey } from '@ton/crypto'
import { Wallet, xrpToDrops, multisign as xrpMultisign } from 'xrpl'
import nacl from 'tweetnacl'
import { prisma } from '@/lib/prisma'
import { CHAINS, COINS } from '@/packages/constants/blockchain'
import { WEB3 } from '@/packages/web3'
import { BTC } from '@/packages/web3/chain/btc'
import { LTC } from '@/packages/web3/chain/ltc'
import { XRP } from '@/packages/web3/chain/xrp'
import { FindTokenByChainIdsAndSymbol } from '@/utils/web3'
import {
  PAYOUT_MODE,
  PAYOUT_PROPOSAL_STATUS,
  PAYOUT_STATUS,
} from '@/packages/constants'
import { getPayoutSettingForChain } from '@/lib/payout/settings'
import { normalizePayoutMode, parseMultisigSigners } from '@/lib/payout/executor'
import { LOCKED_TX_OPTIONS, lockPayoutRow, lockPayoutRowByPayoutId } from '@/lib/db/row-lock'
import {
  closeOpenPayoutProposals,
  isExecutablePayoutStatus,
} from '@/lib/payout/cancel-proposals'
import { outboundBlockMessage, screenStoreAddress } from '@/lib/risk/address-screen'
import { multisigSchemeForChain } from '@/lib/escrow/chain-capabilities'
import { loadStoreChainWallet } from '@/lib/deposit/store-chain-wallet'
import { loadStorePaymentWallet } from '@/lib/payout/store-payment-wallet'
import {
  broadcastBchTransaction,
  buildBchMultisigAddress,
  buildBchUnsignedTx,
  finalizeBchMultisigTx,
  signBchUnsignedTx,
  bchCompressedPubkeyFromWif,
  type BchUnsignedTx,
} from '@/lib/payout/bch-multisig'
import { xrpAccountHasSignerList } from '@/lib/payout/xrp-signer-list'

bitcoin.initEccLib(ecc)
const ECPair = ECPairFactory(ecc)

export type ProposalSignature = {
  address: string
  signature: string
  signedAt: string
}

type UnsignedPayload = {
  scheme: string
  chainId: number
  network: number
  from: string
  to: string
  crypto: string
  amount: string
  threshold: number
  signers: string[]
  psbt?: string
  xrpTx?: Record<string, unknown>
  xrpSigned?: string[]
  bchTx?: BchUnsignedTx
  bchSigs?: Array<{ pubkey: string; signatures: string[] }>
}

function parseSignatures(raw: string): ProposalSignature[] {
  try {
    const parsed = JSON.parse(raw || '[]')
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((row) => ({
        address: String(row?.address || '').trim(),
        signature: String(row?.signature || '').trim(),
        signedAt: String(row?.signedAt || ''),
      }))
      .filter((row) => row.address && row.signature)
  } catch {
    return []
  }
}

function parseUnsigned(raw: string): UnsignedPayload {
  return JSON.parse(raw || '{}') as UnsignedPayload
}

function utxoNetwork(chainId: number, isMainnet: boolean) {
  if (chainId === CHAINS.LITECOIN) return LTC.getNetwork(isMainnet)
  return BTC.getNetwork(isMainnet)
}

function isP2wshChain(chainId: number): boolean {
  return chainId === CHAINS.BITCOIN || chainId === CHAINS.LITECOIN
}

function isUtxoMultisigChain(chainId: number): boolean {
  return isP2wshChain(chainId) || chainId === CHAINS.BITCOINCASH
}

function decodePubkey(raw: string): Buffer {
  const value = String(raw || '').trim()
  if (/^[0-9a-fA-F]{66}$/.test(value) || /^[0-9a-fA-F]{130}$/.test(value)) {
    return Buffer.from(value, 'hex')
  }
  throw new Error('UTXO multisig signers must be compressed or uncompressed public keys')
}

function utxoKeyPair(privateKey: string, network: bitcoin.Network) {
  const raw = String(privateKey || '').trim().replace(/^0x/i, '')
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return ECPair.fromPrivateKey(Buffer.from(raw, 'hex'), { network })
  }
  return ECPair.fromWIF(privateKey, network)
}

export function buildUtxoMultisigAddress(params: {
  chainId: number
  network: number
  threshold: number
  signers: string[]
}): string {
  if (params.chainId === CHAINS.BITCOINCASH) {
    return buildBchMultisigAddress({
      network: params.network,
      threshold: params.threshold,
      signers: params.signers,
    }).address
  }
  const pubkeys = params.signers.map(decodePubkey).sort(Buffer.compare)
  const network = utxoNetwork(params.chainId, params.network === 1)
  const p2ms = bitcoin.payments.p2ms({
    m: params.threshold,
    pubkeys,
    network,
  })
  const p2wsh = bitcoin.payments.p2wsh({ redeem: p2ms, network })
  if (!p2wsh.address) throw new Error('Failed to build UTXO multisig address')
  return p2wsh.address
}

function payloadHash(payload: string): Buffer {
  return createHash('sha256').update(payload).digest()
}

async function loadSetting(params: {
  storeId: number
  userId: number
  chainId: number
  network: number
}) {
  const setting = await getPayoutSettingForChain(params)
  if (!setting || normalizePayoutMode(setting.payout_mode) !== PAYOUT_MODE.Multisig) {
    return { ok: false as const, message: 'Payout mode is not multisig for this chain' }
  }
  return { ok: true as const, setting }
}

async function buildUtxoPsbt(params: {
  chainId: number
  network: number
  from: string
  to: string
  amount: string
  threshold: number
  signers: string[]
}): Promise<string> {
  const isMainnet = params.network === 1
  const network = utxoNetwork(params.chainId, isMainnet)
  const pubkeys = params.signers.map(decodePubkey).sort(Buffer.compare)
  const p2ms = bitcoin.payments.p2ms({ m: params.threshold, pubkeys, network })
  const p2wsh = bitcoin.payments.p2wsh({ redeem: p2ms, network })
  const utxos =
    params.chainId === CHAINS.LITECOIN
      ? await LTC.getAddressUtxo(isMainnet, params.from)
      : await BTC.getAddressUtxo(isMainnet, params.from)
  if (!utxos.length) throw new Error('No spendable UTXOs on the multisig treasury')

  const psbt = new bitcoin.Psbt({ network })
  let total = 0
  for (const utxo of utxos) {
    total += Number(utxo.value)
    psbt.addInput({
      hash: utxo.txid,
      index: utxo.vout,
      witnessUtxo: { script: p2wsh.output as Buffer, value: Number(utxo.value) },
      witnessScript: p2ms.output as Buffer,
    })
  }
  const sendSats = Math.round(Number(params.amount) * 1e8)
  const fee = 600 * utxos.length + 400
  if (total < sendSats + fee) throw new Error('Insufficient multisig treasury balance')
  psbt.addOutput({ address: params.to, value: sendSats })
  const change = total - sendSats - fee
  if (change > 546) psbt.addOutput({ address: params.from, value: change })
  return psbt.toBase64()
}

async function buildXrpPayment(params: {
  network: number
  from: string
  to: string
  amount: string
}): Promise<Record<string, unknown>> {
  const client = XRP.getXrpClient(params.network === 1)
  try {
    await client.connect()
    const info = await client.request({
      command: 'account_info',
      account: params.from,
      ledger_index: 'validated',
    })
    const sequence = Number(info.result.account_data?.Sequence || 0)
    return {
      TransactionType: 'Payment',
      Account: params.from,
      Destination: params.to,
      Amount: xrpToDrops(params.amount),
      Sequence: sequence,
      Fee: '24',
    }
  } finally {
    await client.disconnect()
  }
}

function xrpWalletFromKey(privateKey: string): Wallet {
  const key = String(privateKey || '').trim()
  if (key.startsWith('s')) return Wallet.fromSeed(key)
  try {
    return Wallet.fromSecret(key)
  } catch {
    return Wallet.fromMnemonic(key)
  }
}

export async function proposeChainMultisigPayout(params: {
  storeId: number
  userId: number
  payoutDbId: number
  fromAddress?: string
}) {
  const payout = await prisma.payouts.findFirst({
    where: { id: params.payoutDbId, store_id: params.storeId, status: 1 },
  })
  if (!payout) return { ok: false as const, message: 'Payout not found' }
  if (
    payout.payout_status !== PAYOUT_STATUS.AwaitingPayment &&
    payout.payout_status !== PAYOUT_STATUS.InProgress
  ) {
    return { ok: false as const, message: 'Payout is not ready for multisig execution' }
  }

  const scheme = multisigSchemeForChain(payout.chain_id)
  if (
    scheme !== 'utxo_p2wsh' &&
    scheme !== 'utxo_p2sh' &&
    scheme !== 'xrp_signerlist' &&
    scheme !== 'threshold'
  ) {
    return { ok: false as const, message: 'Chain multisig scheme is not available' }
  }

  const loaded = await loadSetting({
    storeId: params.storeId,
    userId: params.userId,
    chainId: payout.chain_id,
    network: payout.network,
  })
  if (!loaded.ok) return loaded

  const signers = parseMultisigSigners(loaded.setting.multisig_signers)
  const threshold = Math.max(1, Number(loaded.setting.multisig_threshold || 1))
  if (signers.length < threshold) {
    return { ok: false as const, message: 'Configure enough multisig signers for the threshold' }
  }

  let fromAddress = String(params.fromAddress || loaded.setting.multisig_safe_address || '').trim()
  if (isUtxoMultisigChain(payout.chain_id)) {
    try {
      const derived = buildUtxoMultisigAddress({
        chainId: payout.chain_id,
        network: payout.network,
        threshold,
        signers,
      })
      if (fromAddress && fromAddress !== derived) {
        return { ok: false as const, message: 'Configured treasury does not match signer keys' }
      }
      fromAddress = derived
    } catch (e) {
      return {
        ok: false as const,
        message: e instanceof Error ? e.message : 'Invalid UTXO multisig signers',
      }
    }
  }
  if (!fromAddress) {
    const wallet = await loadStoreChainWallet({
      userId: params.userId,
      storeId: params.storeId,
      network: payout.network,
      chainId: payout.chain_id,
    })
    if (!wallet.ok) return wallet
    fromAddress = wallet.wallet.address
  }

  const existing = await prisma.payout_tx_proposals.findFirst({
    where: {
      payout_id: payout.payout_id,
      status: 1,
      proposal_status: {
        in: [PAYOUT_PROPOSAL_STATUS.PendingSignatures, PAYOUT_PROPOSAL_STATUS.Ready],
      },
    },
  })
  if (existing) return { ok: true as const, idempotent: true, proposal: existing }

  const cryptoAmount = payout.crypto_amount
  if (cryptoAmount == null || !(Number(cryptoAmount) > 0)) {
    return { ok: false as const, message: 'Payout crypto_amount is required' }
  }
  const toOk = await WEB3.checkAddress(payout.network === 1, payout.chain_id as CHAINS, payout.address)
  if (!toOk) return { ok: false as const, message: 'Invalid payout destination address' }
  const destScreen = await screenStoreAddress({
    network: payout.network,
    chainId: payout.chain_id,
    address: payout.address,
  })
  const destBlock = outboundBlockMessage(destScreen)
  if (destBlock) return { ok: false as const, message: destBlock }

  const unsigned: UnsignedPayload = {
    scheme,
    chainId: payout.chain_id,
    network: payout.network,
    from: fromAddress,
    to: payout.address,
    crypto: payout.crypto,
    amount: String(cryptoAmount),
    threshold,
    signers,
  }

  try {
    if (isP2wshChain(payout.chain_id)) {
      unsigned.psbt = await buildUtxoPsbt({
        chainId: payout.chain_id,
        network: payout.network,
        from: fromAddress,
        to: payout.address,
        amount: String(cryptoAmount),
        threshold,
        signers,
      })
    }
    if (payout.chain_id === CHAINS.BITCOINCASH) {
      unsigned.bchTx = await buildBchUnsignedTx({
        network: payout.network,
        from: fromAddress,
        to: payout.address,
        amount: String(cryptoAmount),
        threshold,
        signers,
      })
      unsigned.bchSigs = []
    }
    if (payout.chain_id === CHAINS.XRP) {
      unsigned.xrpTx = await buildXrpPayment({
        network: payout.network,
        from: fromAddress,
        to: payout.address,
        amount: String(cryptoAmount),
      })
      unsigned.xrpSigned = []
    }
  } catch (e) {
    return {
      ok: false as const,
      message: e instanceof Error ? e.message : 'Failed to build unsigned payout',
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    const locked = await lockPayoutRow(tx, payout.id)
    if (!locked) return { ok: false as const, message: 'Payout not found' }
    const lockedPayout = await tx.payouts.findFirst({
      where: { id: payout.id, store_id: params.storeId, status: 1 },
    })
    if (!lockedPayout) return { ok: false as const, message: 'Payout not found' }
    if (!isExecutablePayoutStatus(lockedPayout.payout_status)) {
      return { ok: false as const, message: 'Payout is not ready for multisig execution' }
    }
    const existingLocked = await tx.payout_tx_proposals.findFirst({
      where: {
        payout_id: lockedPayout.payout_id,
        status: 1,
        proposal_status: {
          in: [PAYOUT_PROPOSAL_STATUS.PendingSignatures, PAYOUT_PROPOSAL_STATUS.Ready],
        },
      },
    })
    if (existingLocked) {
      return { ok: true as const, idempotent: true, proposal: existingLocked }
    }
    const proposal = await tx.payout_tx_proposals.create({
      data: {
        store_id: params.storeId,
        user_id: params.userId,
        payout_id: lockedPayout.payout_id,
        chain_id: lockedPayout.chain_id,
        network: lockedPayout.network,
        from_address: fromAddress,
        to_address: lockedPayout.address,
        crypto: lockedPayout.crypto,
        crypto_amount: String(cryptoAmount),
        permission_id: 0,
        threshold,
        unsigned_tx: JSON.stringify(unsigned),
        signatures: '[]',
        proposal_status: PAYOUT_PROPOSAL_STATUS.PendingSignatures,
        status: 1,
      },
    })
    if (lockedPayout.payout_status === PAYOUT_STATUS.AwaitingPayment) {
      await tx.payouts.updateMany({
        where: {
          id: lockedPayout.id,
          status: 1,
          payout_status: PAYOUT_STATUS.AwaitingPayment,
        },
        data: { payout_status: PAYOUT_STATUS.InProgress },
      })
    }
    return { ok: true as const, idempotent: false, proposal }
  }, LOCKED_TX_OPTIONS)

  return created
}

function signerPublicId(chainId: number, privateKey: string, network: number, signerAddress: string): string {
  if (isP2wshChain(chainId)) {
    const keyPair = utxoKeyPair(privateKey, utxoNetwork(chainId, network === 1))
    return Buffer.from(keyPair.publicKey).toString('hex')
  }
  return signerAddress
}

function solanaSecret(privateKey: string): Uint8Array {
  if (privateKey.includes(',')) {
    return Uint8Array.from(privateKey.split(',').map(Number))
  }
  return Uint8Array.from(Buffer.from(privateKey, 'hex'))
}

function signPayload(chainId: number, privateKey: string, payload: string, network: number): string {
  const hash = payloadHash(payload)
  if (isP2wshChain(chainId)) {
    const keyPair = utxoKeyPair(privateKey, utxoNetwork(chainId, network === 1))
    return Buffer.from(keyPair.sign(hash)).toString('hex')
  }
  if (chainId === CHAINS.SOLANA) {
    const keypair = Keypair.fromSecretKey(solanaSecret(privateKey))
    return Buffer.from(nacl.sign.detached(hash, keypair.secretKey)).toString('hex')
  }
  if (chainId === CHAINS.TON) {
    const keyPair = keyPairFromSecretKey(Buffer.from(privateKey, 'hex'))
    return Buffer.from(tonSign(hash, keyPair.secretKey)).toString('hex')
  }
  if (chainId === CHAINS.XRP) {
    const wallet = xrpWalletFromKey(privateKey)
    return wallet.publicKey
  }
  if (chainId === CHAINS.BITCOINCASH) {
    return createHash('sha256').update(`${privateKey}:${payload}`).digest('hex')
  }
  throw new Error('Unsupported signer chain')
}

export async function signChainMultisigProposal(params: {
  storeId: number
  proposalId: number
  signerAddress: string
  privateKey: string
}) {
  const proposal = await prisma.payout_tx_proposals.findFirst({
    where: { id: params.proposalId, store_id: params.storeId, status: 1 },
  })
  if (!proposal) return { ok: false as const, message: 'Proposal not found' }
  if (
    proposal.proposal_status !== PAYOUT_PROPOSAL_STATUS.PendingSignatures &&
    proposal.proposal_status !== PAYOUT_PROPOSAL_STATUS.Ready
  ) {
    return { ok: false as const, message: 'Proposal is not open for signatures' }
  }

  const unsigned = parseUnsigned(proposal.unsigned_tx)
  const signers = (unsigned.signers || []).map((s) => String(s).trim())
  let publicId = signerPublicId(
    proposal.chain_id,
    params.privateKey,
    proposal.network,
    params.signerAddress
  )
  if (proposal.chain_id === CHAINS.BITCOINCASH) {
    publicId = await bchCompressedPubkeyFromWif(params.privateKey)
  }
  const allowed = signers.some(
    (signer) =>
      signer.toLowerCase() === publicId.toLowerCase() ||
      signer.toLowerCase() === params.signerAddress.toLowerCase()
  )
  if (signers.length && !allowed) {
    return { ok: false as const, message: 'Signer is not in the configured multisig set' }
  }

  const signatures = parseSignatures(proposal.signatures)
  if (signatures.some((s) => s.address.toLowerCase() === params.signerAddress.toLowerCase())) {
    return { ok: true as const, idempotent: true, proposal, signatures }
  }

  if (isP2wshChain(proposal.chain_id) && unsigned.psbt) {
    const network = utxoNetwork(proposal.chain_id, proposal.network === 1)
    const psbt = bitcoin.Psbt.fromBase64(unsigned.psbt, { network })
    const keyPair = utxoKeyPair(params.privateKey, network)
    psbt.signAllInputs(keyPair)
    unsigned.psbt = psbt.toBase64()
  }

  let signature = ''
  if (proposal.chain_id === CHAINS.BITCOINCASH && unsigned.bchTx) {
    const signed = await signBchUnsignedTx({
      tx: unsigned.bchTx,
      privateKeyWif: params.privateKey,
      network: proposal.network,
    })
    unsigned.bchSigs = [...(unsigned.bchSigs || []).filter((row) => row.pubkey !== signed.pubkey), signed]
    signature = signed.signatures[0] || signed.pubkey
  } else {
    signature = signPayload(
      proposal.chain_id,
      params.privateKey,
      JSON.stringify({ ...unsigned, psbt: unsigned.psbt, xrpSigned: undefined }),
      proposal.network
    )
  }

  if (proposal.chain_id === CHAINS.XRP && unsigned.xrpTx) {
    const wallet = xrpWalletFromKey(params.privateKey)
    const signed = wallet.sign(unsigned.xrpTx as any, true)
    signature = signed.tx_blob
    unsigned.xrpSigned = [...(unsigned.xrpSigned || []), signed.tx_blob]
  }

  signatures.push({
    address: params.signerAddress,
    signature,
    signedAt: new Date().toISOString(),
  })
  const ready = signatures.length >= Number(proposal.threshold || unsigned.threshold || 1)
  await prisma.payout_tx_proposals.updateMany({
    where: { id: proposal.id, status: 1 },
    data: {
      unsigned_tx: JSON.stringify(unsigned),
      signatures: JSON.stringify(signatures),
      proposal_status: ready
        ? PAYOUT_PROPOSAL_STATUS.Ready
        : PAYOUT_PROPOSAL_STATUS.PendingSignatures,
    },
  })
  const updated = await prisma.payout_tx_proposals.findFirst({
    where: { id: proposal.id, status: 1 },
  })
  return {
    ok: true as const,
    idempotent: false,
    proposal: updated || proposal,
    signatures,
  }
}

async function broadcastUtxoPsbt(params: {
  chainId: number
  network: number
  psbt: string
}): Promise<string> {
  const isMainnet = params.network === 1
  const network = utxoNetwork(params.chainId, isMainnet)
  const psbt = bitcoin.Psbt.fromBase64(params.psbt, { network })
  psbt.finalizeAllInputs()
  const hex = psbt.extractTransaction().toHex()
  if (params.chainId === CHAINS.LITECOIN) {
    return LTC.broadcastTransaction(isMainnet, hex)
  }
  return BTC.broadcastTransaction(isMainnet, hex)
}

async function broadcastXrp(params: {
  network: number
  from: string
  unsigned: UnsignedPayload
  executorPrivateKey?: string
  executorMnemonic?: string
}): Promise<string> {
  const signedBlobs = params.unsigned.xrpSigned || []
  if (!(await xrpAccountHasSignerList(params.network, params.from))) {
    throw new Error('Apply an XRP SignerList on the treasury before broadcasting a multisig payout')
  }
  if (signedBlobs.length < Number(params.unsigned.threshold || 1)) {
    throw new Error('XRP multisig is missing signed transaction blobs')
  }
  const client = XRP.getXrpClient(params.network === 1)
  try {
    await client.connect()
    const combined = xrpMultisign(signedBlobs)
    const submitted = await client.submitAndWait(combined)
    const hash = String((submitted.result as { hash?: string }).hash || '')
    if (!hash) throw new Error('XRP multisign submit returned empty hash')
    return hash
  } finally {
    await client.disconnect()
  }
}

export async function broadcastChainMultisigProposal(params: {
  storeId: number
  userId: number
  proposalId: number
  executorPrivateKey?: string
  executorMnemonic?: string
}) {
  const proposal = await prisma.payout_tx_proposals.findFirst({
    where: { id: params.proposalId, store_id: params.storeId, status: 1 },
  })
  if (!proposal) return { ok: false as const, message: 'Proposal not found' }

  const executable = await prisma.$transaction(async (tx) => {
    const locked = await lockPayoutRowByPayoutId(tx, proposal.payout_id)
    if (!locked) return { ok: false as const, message: 'Payout not found' }
    const payout = await tx.payouts.findFirst({
      where: { payout_id: proposal.payout_id, store_id: params.storeId, status: 1 },
    })
    if (!payout || !isExecutablePayoutStatus(payout.payout_status)) {
      await closeOpenPayoutProposals(tx, [proposal.payout_id])
      return { ok: false as const, message: 'Payout is not ready for multisig execution' }
    }
    return { ok: true as const, proposal }
  }, LOCKED_TX_OPTIONS)
  if (!executable.ok) return executable

  const signatures = parseSignatures(proposal.signatures)
  if (signatures.length < proposal.threshold) {
    return { ok: false as const, message: 'Signature threshold is not met' }
  }

  const unsigned = parseUnsigned(proposal.unsigned_tx)
  let executorPrivateKey = String(params.executorPrivateKey || '')
  let executorMnemonic = params.executorMnemonic
  if (!isUtxoMultisigChain(proposal.chain_id) && !executorPrivateKey) {
    const loaded = await loadStorePaymentWallet({
      userId: params.userId,
      storeId: params.storeId,
      chainId: proposal.chain_id,
      network: proposal.network,
    })
    if (!loaded.ok) return loaded
    executorPrivateKey = loaded.wallet.privateKey
    executorMnemonic = loaded.wallet.mnemonic
  }

  let txHash = ''
  try {
    if (isP2wshChain(proposal.chain_id)) {
      if (!unsigned.psbt) throw new Error('Missing unsigned PSBT')
      txHash = await broadcastUtxoPsbt({
        chainId: proposal.chain_id,
        network: proposal.network,
        psbt: unsigned.psbt,
      })
    } else if (proposal.chain_id === CHAINS.BITCOINCASH) {
      if (!unsigned.bchTx) throw new Error('Missing unsigned BCH transaction')
      const hex = finalizeBchMultisigTx({
        tx: unsigned.bchTx,
        signatures: unsigned.bchSigs || [],
        network: proposal.network,
      })
      txHash = await broadcastBchTransaction(proposal.network, unsigned.from, hex)
    } else if (proposal.chain_id === CHAINS.XRP) {
      txHash = await broadcastXrp({
        network: proposal.network,
        from: unsigned.from,
        unsigned,
        executorPrivateKey,
        executorMnemonic,
      })
    } else {
      const token = FindTokenByChainIdsAndSymbol(
        WEB3.getChainIds(proposal.network === 1, proposal.chain_id),
        unsigned.crypto as COINS
      )
      if (!token) throw new Error('Unsupported payout crypto')
      txHash = await WEB3.sendTransaction(proposal.network === 1, {
        coin: token,
        from: unsigned.from,
        to: unsigned.to,
        value: unsigned.amount,
        privateKey: executorPrivateKey,
        mnemonic: executorMnemonic,
      })
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : 'broadcast failed'
    await prisma.payout_tx_proposals.updateMany({
      where: { id: proposal.id },
      data: { proposal_status: PAYOUT_PROPOSAL_STATUS.Failed, last_error: message.slice(0, 2000) },
    })
    return { ok: false as const, message }
  }

  if (!txHash) return { ok: false as const, message: 'Broadcast returned empty tx hash' }

  await prisma.payout_tx_proposals.updateMany({
    where: { id: proposal.id },
    data: { proposal_status: PAYOUT_PROPOSAL_STATUS.Broadcast, tx: txHash, last_error: null },
  })
  await prisma.payouts.updateMany({
    where: { payout_id: proposal.payout_id, store_id: params.storeId, status: 1 },
    data: { payout_status: PAYOUT_STATUS.Completed, tx: txHash },
  })
  const updated = await prisma.payout_tx_proposals.findFirst({ where: { id: proposal.id } })
  return {
    ok: true as const,
    idempotent: false,
    proposal: updated || proposal,
    txHash,
  }
}

export function chainUsesNativeMultisig(chainId: number): boolean {
  const scheme = multisigSchemeForChain(chainId)
  return (
    scheme === 'utxo_p2wsh' ||
    scheme === 'utxo_p2sh' ||
    scheme === 'xrp_signerlist' ||
    scheme === 'threshold'
  )
}
