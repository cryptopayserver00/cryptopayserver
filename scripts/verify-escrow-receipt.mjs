#!/usr/bin/env node
/**
 * Verify a signed CryptoPayServer escrow receipt offline. No dependencies.
 *
 * Usage:
 *   node verify-escrow-receipt.mjs receipt.json [--key <trusted key id>]
 *
 * Without --key this only proves the file is intact. Pass the key id the store
 * published to also confirm who signed it.
 */
import { createHash, createPublicKey, verify } from 'crypto'
import { readFileSync } from 'fs'

const FORMAT = 'cryptopayserver.escrow-receipt.v1'
const ALGORITHM = 'ES256K'
// DER prefix for a compressed secp256k1 SubjectPublicKeyInfo.
const SPKI_PREFIX = Buffer.from('3036301006072a8648ce3d020106052b8104000a032200', 'hex')
const HALF_N = BigInt('0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0')

const sha256 = (data) => createHash('sha256').update(data).digest()
const isHex = (v, bytes) =>
  typeof v === 'string' && v.length === bytes * 2 && /^[0-9a-f]+$/.test(v)

function fail(message) {
  console.error(`INVALID: ${message}`)
  process.exit(1)
}

const args = process.argv.slice(2)
const keyFlag = args.indexOf('--key')
const trustedKey = keyFlag >= 0 ? String(args[keyFlag + 1] || '').toLowerCase() : ''
const file = args.find((a, i) => !a.startsWith('--') && (keyFlag < 0 || i !== keyFlag + 1))
if (!file || (keyFlag >= 0 && !isHex(trustedKey, 32))) {
  console.error('Usage: node verify-escrow-receipt.mjs receipt.json [--key <64-hex key id>]')
  process.exit(2)
}

let r
try {
  r = JSON.parse(readFileSync(file, 'utf8'))
} catch (e) {
  fail(`cannot read receipt (${e.message})`)
}
if (!r || r.format !== FORMAT || r.algorithm !== ALGORITHM) fail('unsupported receipt format')
if (
  typeof r.payload !== 'string' ||
  !isHex(r.key_id, 32) ||
  !isHex(r.public_key, 33) ||
  !isHex(r.payload_sha256, 32) ||
  !isHex(r.signature, 64)
) {
  fail('malformed receipt')
}

const publicKey = Buffer.from(r.public_key, 'hex')
if (sha256(Buffer.from(r.payload, 'utf8')).toString('hex') !== r.payload_sha256) {
  fail('payload was changed (hash mismatch)')
}
if (sha256(publicKey).toString('hex') !== r.key_id) fail('key id does not match public key')

let ok = false
try {
  const signature = Buffer.from(r.signature, 'hex')
  ok =
    BigInt(`0x${r.signature.slice(64)}`) <= HALF_N &&
    verify(
      'sha256',
      Buffer.from(`${FORMAT}\n${r.payload}`, 'utf8'),
      {
        key: createPublicKey({
          key: Buffer.concat([SPKI_PREFIX, publicKey]),
          format: 'der',
          type: 'spki',
        }),
        dsaEncoding: 'ieee-p1363',
      },
      signature
    )
} catch {
  ok = false
}
if (!ok) fail('signature does not match')

let payload
try {
  payload = JSON.parse(r.payload)
} catch {
  fail('malformed payload')
}
if (payload?.key_id !== r.key_id || payload?.format !== FORMAT) fail('payload key id mismatch')
if (trustedKey && trustedKey !== r.key_id) fail(`signed by a different key (${r.key_id})`)

console.log(
  trustedKey
    ? 'VALID: signature matches the trusted key.'
    : 'INTACT: signature is valid. Compare the key id below with the key the store published.'
)
console.log(`key id:  ${r.key_id}`)
console.log(`sha256:  ${r.payload_sha256}`)
console.log(JSON.stringify(payload, null, 2))
