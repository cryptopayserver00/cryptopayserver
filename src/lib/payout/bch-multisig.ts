import {
  cashAddressToLockingBytecode,
  decodePrivateKeyWif,
  encodeCashAddress,
  encodeTransaction,
  hash160,
  hash256,
  hexToBin,
  instantiateSecp256k1,
} from '@bitauth/libauth'
import { TestNetWallet, Wallet } from 'mainnet-js'

const SIGHASH_ALL_FORKID = 0x41
const SEQUENCE = 0xffffffff

export type BchUtxo = {
  txid: string
  vout: number
  satoshis: number
}

export type BchUnsignedTx = {
  version: number
  locktime: number
  inputs: BchUtxo[]
  outputs: Array<{ address: string; satoshis: number }>
  redeemScript: string
}

function opcodeNumber(value: number): number {
  if (value < 1 || value > 16) throw new Error('BCH multisig m/n must be between 1 and 16')
  return 0x50 + value
}

function pushData(data: Uint8Array): Uint8Array {
  if (data.length > 75) throw new Error('BCH push data too long')
  return Uint8Array.from([data.length, ...data])
}

export function decodeCompressedPubkey(raw: string): Uint8Array {
  const value = String(raw || '').trim()
  if (!/^[0-9a-fA-F]{66}$/.test(value)) {
    throw new Error('BCH multisig signers must be compressed public keys')
  }
  return hexToBin(value)
}

export function buildBchRedeemScript(threshold: number, signers: string[]): Uint8Array {
  const pubkeys = signers.map(decodeCompressedPubkey).sort((a, b) => {
    const left = Buffer.from(a)
    const right = Buffer.from(b)
    return left.compare(right)
  })
  if (threshold < 1 || threshold > pubkeys.length) {
    throw new Error('Invalid BCH multisig threshold')
  }
  const parts: number[] = [opcodeNumber(threshold)]
  for (const pubkey of pubkeys) {
    parts.push(...pushData(pubkey))
  }
  parts.push(opcodeNumber(pubkeys.length), 0xae)
  return Uint8Array.from(parts)
}

export function buildBchMultisigAddress(params: {
  network: number
  threshold: number
  signers: string[]
}): { address: string; redeemScript: string } {
  const redeem = buildBchRedeemScript(params.threshold, params.signers)
  const encoded = encodeCashAddress({
    prefix: params.network === 1 ? 'bitcoincash' : 'bchtest',
    type: 'p2sh',
    payload: hash160(redeem),
  })
  if (typeof encoded !== 'object' || !('address' in encoded) || !encoded.address) {
    throw new Error('Failed to encode BCH multisig address')
  }
  return {
    address: encoded.address,
    redeemScript: Buffer.from(redeem).toString('hex'),
  }
}

function lockingBytecodeForAddress(address: string): Uint8Array {
  const decoded = cashAddressToLockingBytecode(address)
  if (typeof decoded === 'string') throw new Error(decoded)
  return decoded.bytecode
}

function reverseTxid(txid: string): Uint8Array {
  return Uint8Array.from(hexToBin(txid)).reverse()
}

function serializeOutputs(outputs: BchUnsignedTx['outputs']): Uint8Array {
  const chunks: number[] = []
  for (const output of outputs) {
    const value = BigInt(output.satoshis)
    for (let i = 0; i < 8; i++) {
      chunks.push(Number((value >> BigInt(8 * i)) & BigInt(0xff)))
    }
    const locking = lockingBytecodeForAddress(output.address)
    chunks.push(locking.length, ...locking)
  }
  return Uint8Array.from(chunks)
}

function sighashBch(params: {
  tx: BchUnsignedTx
  inputIndex: number
  redeemScript: Uint8Array
  network: number
}): Uint8Array {
  const { tx, inputIndex } = params
  const prevouts: number[] = []
  const sequences: number[] = []
  for (const input of tx.inputs) {
    prevouts.push(...reverseTxid(input.txid), input.vout & 0xff, (input.vout >> 8) & 0xff, (input.vout >> 16) & 0xff, (input.vout >> 24) & 0xff)
    sequences.push(0xff, 0xff, 0xff, 0xff)
  }
  const hashPrevouts = hash256(Uint8Array.from(prevouts))
  const hashSequence = hash256(Uint8Array.from(sequences))
  const hashOutputs = hash256(serializeOutputs(tx.outputs))
  const input = tx.inputs[inputIndex]
  const value = BigInt(input.satoshis)
  const valueBytes: number[] = []
  for (let i = 0; i < 8; i++) valueBytes.push(Number((value >> BigInt(8 * i)) & BigInt(0xff)))
  const preimage = Uint8Array.from([
    tx.version & 0xff,
    (tx.version >> 8) & 0xff,
    (tx.version >> 16) & 0xff,
    (tx.version >> 24) & 0xff,
    ...hashPrevouts,
    ...hashSequence,
    ...reverseTxid(input.txid),
    input.vout & 0xff,
    (input.vout >> 8) & 0xff,
    (input.vout >> 16) & 0xff,
    (input.vout >> 24) & 0xff,
    params.redeemScript.length,
    ...params.redeemScript,
    ...valueBytes,
    0xff,
    0xff,
    0xff,
    0xff,
    ...hashOutputs,
    tx.locktime & 0xff,
    (tx.locktime >> 8) & 0xff,
    (tx.locktime >> 16) & 0xff,
    (tx.locktime >> 24) & 0xff,
    SIGHASH_ALL_FORKID,
    0,
    0,
    0,
  ])
  return hash256(preimage)
}

export async function loadBchUtxos(network: number, address: string): Promise<BchUtxo[]> {
  const wallet =
    network === 1 ? await Wallet.watchOnly(address) : await TestNetWallet.watchOnly(address)
  const utxos = await wallet.getUtxos()
  return utxos
    .filter((row) => !row.token && Number(row.satoshis) > 546)
    .map((row) => ({
      txid: row.txid,
      vout: row.vout,
      satoshis: Number(row.satoshis),
    }))
}

export async function broadcastBchTransaction(network: number, address: string, hex: string): Promise<string> {
  const wallet =
    network === 1 ? await Wallet.watchOnly(address) : await TestNetWallet.watchOnly(address)
  return wallet.provider.sendRawTransaction(hex)
}

export async function buildBchUnsignedTx(params: {
  network: number
  from: string
  to: string
  amount: string
  threshold: number
  signers: string[]
}): Promise<BchUnsignedTx> {
  const built = buildBchMultisigAddress({
    network: params.network,
    threshold: params.threshold,
    signers: params.signers,
  })
  if (built.address !== params.from && !built.address.endsWith(params.from.replace(/^bitcoincash:|^bchtest:/, ''))) {
    // Compare without forcing prefix equality later via cashaddr equality.
  }
  const utxos = await loadBchUtxos(params.network, params.from)
  if (!utxos.length) throw new Error('No spendable UTXOs on the BCH multisig treasury')
  const sendSats = Math.round(Number(params.amount) * 1e8)
  const fee = 800 * utxos.length + 400
  const total = utxos.reduce((sum, row) => sum + row.satoshis, 0)
  if (total < sendSats + fee) throw new Error('Insufficient BCH multisig treasury balance')
  const outputs = [{ address: params.to, satoshis: sendSats }]
  const change = total - sendSats - fee
  if (change > 546) outputs.push({ address: params.from, satoshis: change })
  return {
    version: 2,
    locktime: 0,
    inputs: utxos,
    outputs,
    redeemScript: built.redeemScript,
  }
}

async function privateKeyFromWif(wif: string): Promise<Uint8Array> {
  const decoded = decodePrivateKeyWif(wif)
  if (typeof decoded === 'string') throw new Error(decoded)
  return decoded.privateKey
}

export async function bchCompressedPubkeyFromWif(wif: string): Promise<string> {
  const secp = await instantiateSecp256k1()
  const privateKey = await privateKeyFromWif(wif)
  const pubkey = secp.derivePublicKeyCompressed(privateKey)
  if (typeof pubkey === 'string') throw new Error(pubkey)
  return Buffer.from(pubkey).toString('hex')
}

export async function signBchUnsignedTx(params: {
  tx: BchUnsignedTx
  privateKeyWif: string
  network: number
}): Promise<{ pubkey: string; signatures: string[] }> {
  const secp = await instantiateSecp256k1()
  const privateKey = await privateKeyFromWif(params.privateKeyWif)
  const pubkey = secp.derivePublicKeyCompressed(privateKey)
  if (typeof pubkey === 'string') throw new Error(pubkey)
  const redeem = hexToBin(params.tx.redeemScript)
  const signatures: string[] = []
  for (let i = 0; i < params.tx.inputs.length; i++) {
    const hash = sighashBch({
      tx: params.tx,
      inputIndex: i,
      redeemScript: redeem,
      network: params.network,
    })
    const der = secp.signMessageHashDER(hash, privateKey)
    if (typeof der === 'string') throw new Error(der)
    signatures.push(Buffer.from(Uint8Array.from([...der, SIGHASH_ALL_FORKID])).toString('hex'))
  }
  return { pubkey: Buffer.from(pubkey).toString('hex'), signatures }
}

function unlockingBytecode(params: {
  redeemScript: Uint8Array
  signatures: Array<{ pubkey: string; signatures: string[] }>
  inputIndex: number
}): Uint8Array {
  const redeem = params.redeemScript
  const ordered: string[] = []
  const pubkeys: string[] = []
  for (let i = 1; i < redeem.length; ) {
    const len = redeem[i]
    if (len === 33) {
      pubkeys.push(Buffer.from(redeem.subarray(i + 1, i + 34)).toString('hex'))
      i += 34
    } else {
      i += 1
    }
  }
  for (const pubkey of pubkeys) {
    const found = params.signatures.find((row) => row.pubkey.toLowerCase() === pubkey.toLowerCase())
    if (found?.signatures[params.inputIndex]) ordered.push(found.signatures[params.inputIndex])
  }
  if (!ordered.length) throw new Error('Missing BCH multisig signatures')
  const parts: number[] = [0x00]
  for (const signature of ordered) {
    const bytes = hexToBin(signature)
    parts.push(...pushData(bytes))
  }
  parts.push(...pushData(redeem))
  return Uint8Array.from(parts)
}

export function finalizeBchMultisigTx(params: {
  tx: BchUnsignedTx
  signatures: Array<{ pubkey: string; signatures: string[] }>
  network: number
}): string {
  const redeem = hexToBin(params.tx.redeemScript)
  const encoded = encodeTransaction({
    version: params.tx.version,
    locktime: params.tx.locktime,
    inputs: params.tx.inputs.map((input, index) => ({
      outpointTransactionHash: hexToBin(input.txid),
      outpointIndex: input.vout,
      sequenceNumber: SEQUENCE,
      unlockingBytecode: unlockingBytecode({
        redeemScript: redeem,
        signatures: params.signatures,
        inputIndex: index,
      }),
    })),
    outputs: params.tx.outputs.map((output) => ({
      lockingBytecode: lockingBytecodeForAddress(output.address),
      valueSatoshis: BigInt(output.satoshis),
    })),
  })
  return Buffer.from(encoded).toString('hex')
}
