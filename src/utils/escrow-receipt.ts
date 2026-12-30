import { secp256k1 } from 'ethereum-cryptography/secp256k1'
import { sha256 } from 'ethereum-cryptography/sha256'
import { bytesToHex, hexToBytes, utf8ToBytes } from 'ethereum-cryptography/utils'

/**
 * Signed escrow receipt format, shared by the server (signing) and the browser (verifying).
 * Keep scripts/verify-escrow-receipt.mjs in sync with this file.
 */

export const ESCROW_RECEIPT_FORMAT = 'cryptopayserver.escrow-receipt.v1'
export const ESCROW_RECEIPT_ALGORITHM = 'ES256K'
/** Domain-separation prefix so a receipt signature is valid only for receipts. */
export const ESCROW_RECEIPT_SIGNING_PREFIX = `${ESCROW_RECEIPT_FORMAT}\n`
export const ESCROW_REASON_MAX_LENGTH = 500
export const ESCROW_RECEIPT_MAX_BYTES = 64 * 1024

export type EscrowDecisionType = 'release' | 'refund'
export type EscrowReceiptChannel = 'dashboard' | 'api'
export type EscrowReceiptPayoutRole = 'platform' | 'beneficiary' | 'refund'

export type EscrowReceiptPayout = {
  role: EscrowReceiptPayoutRole
  amount: string
  address: string | null
  payout_id: string | null
}

export type EscrowReceiptPayload = {
  format: string
  receipt_id: string
  type: EscrowDecisionType
  phase: string
  operation_id: string
  key_id: string
  issuer: string | null
  store: { id: number; name: string }
  invoice: {
    order_id: string
    chain_id: number
    chain: string
    network: 'mainnet' | 'testnet'
    crypto: string
    crypto_amount: string
    fiat_amount: string
    fiat_currency: string
    payment_tx: string | null
    paid_from: string | null
    paid_to: string | null
    held_at: string | null
  }
  decision: {
    decided_at: string
    channel: EscrowReceiptChannel
    role: string | null
    reason: string | null
  }
  amount: string
  platform_fee_bps: number | null
  full_refund: boolean | null
  payouts: EscrowReceiptPayout[]
  previous_receipt_sha256: string | null
}

/** `payload` is the exact JSON text that was signed; never re-serialize it. */
export type EscrowReceiptEnvelope = {
  format: string
  algorithm: string
  key_id: string
  public_key: string
  payload: string
  payload_sha256: string
  signature: string
}

export type EscrowReceiptVerification =
  | { valid: true; payload: EscrowReceiptPayload; keyId: string; payloadSha256: string }
  | {
      valid: false
      error: 'malformed' | 'unsupported' | 'hash_mismatch' | 'key_mismatch' | 'bad_signature'
    }

const HEX = /^[0-9a-f]+$/

function isHex(value: unknown, bytes: number): value is string {
  return typeof value === 'string' && value.length === bytes * 2 && HEX.test(value)
}

export function sha256Hex(data: string | Uint8Array): string {
  return bytesToHex(sha256(typeof data === 'string' ? utf8ToBytes(data) : data))
}

export function escrowReceiptKeyId(publicKeyHex: string): string {
  return sha256Hex(hexToBytes(publicKeyHex))
}

function signingDigest(payload: string): Uint8Array {
  return sha256(utf8ToBytes(ESCROW_RECEIPT_SIGNING_PREFIX + payload))
}

export function escrowReceiptPublicKey(privateKeyHex: string): string {
  return bytesToHex(secp256k1.getPublicKey(hexToBytes(privateKeyHex), true))
}

export function generateEscrowReceiptKeyPair(): {
  privateKey: string
  publicKey: string
  keyId: string
} {
  const privateKey = bytesToHex(secp256k1.utils.randomPrivateKey())
  const publicKey = escrowReceiptPublicKey(privateKey)
  return { privateKey, publicKey, keyId: escrowReceiptKeyId(publicKey) }
}

export function signEscrowReceipt(
  payload: EscrowReceiptPayload,
  privateKeyHex: string
): EscrowReceiptEnvelope {
  const publicKey = escrowReceiptPublicKey(privateKeyHex)
  const keyId = escrowReceiptKeyId(publicKey)
  const text = JSON.stringify({ ...payload, format: ESCROW_RECEIPT_FORMAT, key_id: keyId })
  const signature = secp256k1
    .sign(signingDigest(text), hexToBytes(privateKeyHex), { lowS: true })
    .toCompactHex()
  return {
    format: ESCROW_RECEIPT_FORMAT,
    algorithm: ESCROW_RECEIPT_ALGORITHM,
    key_id: keyId,
    public_key: publicKey,
    payload: text,
    payload_sha256: sha256Hex(text),
    signature,
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isPayloadShape(value: unknown): value is EscrowReceiptPayload {
  return (
    isObject(value) &&
    typeof value.receipt_id === 'string' &&
    (value.type === 'release' || value.type === 'refund') &&
    isObject(value.store) &&
    isObject(value.invoice) &&
    isObject(value.decision) &&
    Array.isArray(value.payouts) &&
    value.payouts.every(isObject)
  )
}

/**
 * Checks integrity only. A valid result proves the payload was signed by the embedded key;
 * callers must still compare `keyId` with a key they trust for that store.
 */
export function verifyEscrowReceipt(input: unknown): EscrowReceiptVerification {
  if (!isObject(input)) return { valid: false, error: 'malformed' }
  if (input.format !== ESCROW_RECEIPT_FORMAT || input.algorithm !== ESCROW_RECEIPT_ALGORITHM) {
    return { valid: false, error: 'unsupported' }
  }
  const { key_id, public_key, payload, payload_sha256, signature } = input
  if (
    typeof payload !== 'string' ||
    !payload ||
    payload.length > ESCROW_RECEIPT_MAX_BYTES ||
    !isHex(key_id, 32) ||
    !isHex(public_key, 33) ||
    !isHex(payload_sha256, 32) ||
    !isHex(signature, 64)
  ) {
    return { valid: false, error: 'malformed' }
  }
  if (sha256Hex(payload) !== payload_sha256) return { valid: false, error: 'hash_mismatch' }
  if (escrowReceiptKeyId(public_key) !== key_id) return { valid: false, error: 'key_mismatch' }

  let ok = false
  try {
    ok = secp256k1.verify(hexToBytes(signature), signingDigest(payload), hexToBytes(public_key), {
      lowS: true,
    })
  } catch {
    ok = false
  }
  if (!ok) return { valid: false, error: 'bad_signature' }

  let parsed: unknown
  try {
    parsed = JSON.parse(payload)
  } catch {
    return { valid: false, error: 'malformed' }
  }
  if (!isPayloadShape(parsed) || parsed.format !== ESCROW_RECEIPT_FORMAT) {
    return { valid: false, error: 'malformed' }
  }
  if (parsed.key_id !== key_id) return { valid: false, error: 'key_mismatch' }

  return { valid: true, payload: parsed, keyId: key_id, payloadSha256: payload_sha256 }
}

export function isEscrowReceiptId(value: unknown): value is string {
  return isHex(value, 16)
}

export function escrowReceiptPath(receiptId: string): string {
  return `/receipts/${receiptId}`
}

export function normalizeEscrowReason(
  raw: unknown
): { ok: true; reason: string | null } | { ok: false; message: string } {
  if (raw === undefined || raw === null) return { ok: true, reason: null }
  if (typeof raw !== 'string') return { ok: false, message: 'reason must be a string' }
  // Drop control characters except newlines and tabs.
  const reason = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
  if (!reason) return { ok: true, reason: null }
  if (reason.length > ESCROW_REASON_MAX_LENGTH) {
    return { ok: false, message: `reason must be at most ${ESCROW_REASON_MAX_LENGTH} characters` }
  }
  return { ok: true, reason }
}
