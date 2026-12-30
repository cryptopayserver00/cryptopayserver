import { beforeEach, describe, expect, it, vi } from 'vitest'
import { spawnSync } from 'child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import type { NextApiRequest, NextApiResponse } from 'next'

const db = vi.hoisted(() => ({
  keys: [] as any[],
  decisions: [] as any[],
  audits: [] as any[],
  events: [] as any[],
  settings: {} as any,
  auth: {} as any,
  webhooks: [] as any[],
  invoice: {} as any,
}))

vi.mock('@/lib/prisma', () => {
  const match = (row: any, where: any) =>
    Object.entries(where).every(([k, v]) => row[k] === v)
  return {
    prisma: {
      users: { findFirst: async () => ({ email: 'ops@example.com' }) },
      stores: { findFirst: async () => ({ name: 'Demo Store' }) },
      api_key_settings: { findFirst: async () => ({ label: 'backend' }) },
      payouts: { findFirst: async () => ({ address: '0xplatform' }) },
      escrow_settings: { findFirst: async () => db.settings },
      operation_audit_logs: { create: async ({ data }: any) => db.audits.push(data) },
      invoice_events: { create: async ({ data }: any) => db.events.push(data) },
      escrow_receipt_keys: {
        findUnique: async ({ where }: any) => db.keys.find((k) => match(k, where)) || null,
        create: async ({ data }: any) => {
          const row = { id: db.keys.length + 1, ...data }
          db.keys.push(row)
          return row
        },
        updateMany: async ({ where, data }: any) => {
          db.keys.filter((k) => match(k, where)).forEach((k) => Object.assign(k, data))
        },
      },
      escrow_decisions: {
        findFirst: async ({ where }: any) =>
          [...db.decisions].reverse().find((d) => match(d, where)) || null,
        findMany: async ({ where }: any) => db.decisions.filter((d) => match(d, where)),
        create: async ({ data }: any) => {
          const row = { id: db.decisions.length + 1, ...data }
          db.decisions.push(row)
          return row
        },
      },
    },
  }
})

vi.mock('@/lib/auth', () => ({
  STORE_PERMISSION: { ModifyInvoices: 3 },
  requireAuthOrApiKey: async () => db.auth,
  apiKeyHasPermission: () => true,
  getStoreAccess: async () => ({ role: 'Manager' }),
  storeAccessHasPermission: () => true,
  forbidden: () => undefined,
  rateLimit: async () => true,
}))
vi.mock('@/packages/constants', async () => ({
  ...(await vi.importActual<object>('@/packages/constants/audit')),
  EMAIL_RULE_TRIGGER: {},
  NOTIFICATION_SETTING_ID: {},
  NOTIFICATION_TYPE: {},
}))
vi.mock('@/lib/auth/rate-limit', () => ({ getClientIp: () => '127.0.0.1' }))
vi.mock('@/lib/notifications/notify', () => ({ createStoreOwnerNotification: async () => {} }))
vi.mock('@/lib/email/deliver-rules', () => ({
  deliverEmailRules: async () => {},
  invoiceEmailVars: () => ({}),
}))
vi.mock('@/lib/escrow/notify', () => ({
  deliverInvoiceEventWebhooks: async (_i: any, event: string, extras: any) => {
    db.webhooks.push({ event, extras })
  },
}))
vi.mock('@/lib/escrow/release', () => ({
  releaseInvoiceEscrow: async ({ releaseId }: any) => {
    if (db.invoice.escrow_status === 'released') {
      return { ok: true, invoice: db.invoice, idempotent: true }
    }
    Object.assign(db.invoice, {
      escrow_status: 'released',
      release_id: releaseId,
      released_at: new Date('2026-12-01T10:00:00Z'),
      platform_crypto_amount: 20,
      beneficiary_crypto_amount: 80,
      platform_payout_id: BigInt(11),
      beneficiary_payout_id: BigInt(12),
    })
    return { ok: true, invoice: db.invoice, idempotent: false }
  },
}))
vi.mock('@/lib/escrow/refund', () => ({
  refundInvoiceEscrow: async ({ refundId }: any) => ({
    ok: true,
    invoice: db.invoice,
    idempotent: false,
    full: false,
    phase: 'post_release',
    refund: {
      refund_id: refundId,
      phase: 'post_release',
      crypto_amount: '5.000000',
      refund_address: '0xbuyer',
      payout_id: BigInt(13),
      created_at: new Date('2026-12-02T10:00:00Z'),
    },
  }),
}))

import { CHAINS } from '../src/packages/constants/blockchain/chain'
import releaseHandler from '../src/pages/api/invoice/release_invoice_escrow'
import refundHandler from '../src/pages/api/invoice/refund_invoice_escrow'
import {
  decisionReceiptEnvelope,
  getOrCreateReceiptSigningKey,
  loadCheckoutEscrowSummary,
} from '../src/lib/escrow/decision'
import {
  generateEscrowReceiptKeyPair,
  normalizeEscrowReason,
  sha256Hex,
  verifyEscrowReceipt,
} from '../src/utils/escrow-receipt'

async function call(handler: any, body: Record<string, unknown>) {
  let out: any
  const res = {
    status() {
      return this
    },
    json(payload: any) {
      out = payload
      return this
    },
    setHeader() {},
    getHeader() {},
    end() {},
  } as unknown as NextApiResponse
  const req = {
    method: 'POST',
    headers: {},
    body: { store_id: 1, order_id: 1042, ...body },
  } as unknown as NextApiRequest
  await handler(req, res)
  return out
}

beforeEach(() => {
  process.env.ENCRYPTION_KEY = 'k'.repeat(40)
  db.keys = []
  db.decisions = []
  db.audits = []
  db.events = []
  db.webhooks = []
  db.settings = { require_api_reason: 2, share_receipts_on_checkout: 2, platform_address: '' }
  db.auth = { userId: 1, storeId: 1, via: 'session', actorUserId: 7 }
  db.invoice = {
    id: 3,
    user_id: 1,
    store_id: 1,
    order_id: BigInt(1042),
    chain_id: CHAINS.ARBITRUM,
    network: 1,
    crypto: 'USDC',
    crypto_amount: 100,
    amount: 100,
    currency: 'USD',
    escrow_status: 'held',
    hash: '0xabc',
    from_address: '0xbuyer',
    to_address: '0xstore',
    destination_address: '0xstore',
    beneficiary_address: '0xseller',
    platform_fee_bps: 2000,
    held_at: new Date('2026-11-30T10:00:00Z'),
  }
})

describe('escrow decisions', () => {
  it('requires a reason from the dashboard', async () => {
    const out = await call(releaseHandler, { release_id: 'r1', reason: '  ' })
    expect(out).toMatchObject({ result: false, message: 'reason is required' })
    expect(db.invoice.escrow_status).toBe('held')
  })

  it('records actor, reason, audit row and a signed receipt on release', async () => {
    const out = await call(releaseHandler, { release_id: 'r1', reason: 'Order delivered' })
    expect(out.result).toBe(true)
    expect(out.data.receiptUrl).toContain(`/receipts/${out.data.receiptId}`)

    expect(db.decisions[0]).toMatchObject({
      actor_type: 'session',
      actor_user_id: 7,
      actor_label: 'ops@example.com',
      actor_role: 'Manager',
      reason: 'Order delivered',
    })
    expect(db.audits[0]).toMatchObject({
      action: 'escrow.release',
      category: 'escrow',
      actor_user_id: 7,
      resource_id: '1042',
    })
    expect(db.events[0].message).toBe('Escrow released (r1) by ops@example.com — Order delivered')
    expect(db.webhooks[0].extras).toMatchObject({
      receipt_id: out.data.receiptId,
      decision_reason: 'Order delivered',
      decision_channel: 'dashboard',
    })

    const envelope = decisionReceiptEnvelope(db.decisions[0])
    expect(envelope.payload).not.toContain('ops@example.com')
    const checked = verifyEscrowReceipt(envelope)
    expect(checked.valid).toBe(true)
    if (!checked.valid) return
    expect(checked.payload.amount).toBe('100')
    expect(checked.payload.invoice.chain).toBe('Arbitrum')
    expect(checked.payload.decision).toEqual({
      decided_at: '2026-12-01T10:00:00.000Z',
      channel: 'dashboard',
      role: 'Manager',
      reason: 'Order delivered',
    })
    expect(checked.payload.payouts[0]).toMatchObject({ address: '0xplatform', payout_id: '11' })
  })

  it('returns the original receipt on an idempotent retry', async () => {
    const first = await call(releaseHandler, { release_id: 'r1', reason: 'First' })
    const again = await call(releaseHandler, { release_id: 'r1', reason: 'Changed' })
    expect(again.data.receiptId).toBe(first.data.receiptId)
    expect(again.data.reason).toBe('First')
    expect(db.decisions).toHaveLength(1)
    expect(db.audits).toHaveLength(1)
  })

  it('records API key callers and honors the store reason requirement', async () => {
    db.auth = { userId: 1, storeId: 1, via: 'api_key', apiKeyId: 9, permissions: '3' }
    db.settings.require_api_reason = 1
    expect((await call(releaseHandler, { release_id: 'r1' })).result).toBe(false)

    db.settings.require_api_reason = 2
    expect((await call(releaseHandler, { release_id: 'r1' })).result).toBe(true)
    expect(db.decisions[0]).toMatchObject({ actor_type: 'api_key', actor_api_key_id: 9 })
    expect(db.audits[0].actor_email).toBe('api-key:#9 (backend)')
    expect(JSON.parse(db.audits[0].metadata).credentialId).toBe(9)
    expect(db.decisions[0].receipt_payload).not.toContain('backend')
  })

  it('chains a refund receipt to the previous one', async () => {
    await call(releaseHandler, { release_id: 'r1', reason: 'Delivered' })
    await call(refundHandler, { refund_id: 'f1', reason: 'Damaged item', allow_post_release: 1 })
    const payload = JSON.parse(db.decisions[1].receipt_payload)
    expect(payload).toMatchObject({
      type: 'refund',
      phase: 'post_release',
      amount: '5',
      full_refund: false,
      previous_receipt_sha256: db.decisions[0].receipt_hash,
    })
    expect(db.audits[1].action).toBe('escrow.refund')
    expect(db.webhooks.at(-1).extras.refund_id).toBe('f1')
  })

  it('still audits when the receipt cannot be signed', async () => {
    delete process.env.ENCRYPTION_KEY
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const out = await call(releaseHandler, { release_id: 'r1', reason: 'Delivered' })
    spy.mockRestore()
    expect(out.result).toBe(true)
    expect(out.data.receiptId).toBeNull()
    expect(db.audits).toHaveLength(1)
  })

  it('stores the signing key encrypted and rotates an unreadable key', async () => {
    const first = await getOrCreateReceiptSigningKey(1)
    expect(db.keys[0].private_key).toMatch(/^enc:v1:/)
    expect((await getOrCreateReceiptSigningKey(1)).keyId).toBe(first.keyId)

    process.env.ENCRYPTION_KEY = 'z'.repeat(40)
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const second = await getOrCreateReceiptSigningKey(1)
    spy.mockRestore()
    expect(second.keyId).not.toBe(first.keyId)
    expect(db.keys[0]).toMatchObject({ status: 2, active_store_id: null })
  })

  it('exposes receipts on checkout only when the store opted in', async () => {
    await call(releaseHandler, { release_id: 'r1', reason: 'Delivered' })
    expect(await loadCheckoutEscrowSummary(db.invoice)).toBeNull()
    db.settings.share_receipts_on_checkout = 1
    const summary = await loadCheckoutEscrowSummary(db.invoice)
    expect(summary?.status).toBe('released')
    expect(summary?.receipts).toHaveLength(1)
  })
})

describe('receipt verification', () => {
  async function receipt() {
    await call(releaseHandler, { release_id: 'r1', reason: 'Delivered 已交付' })
    return decisionReceiptEnvelope(db.decisions[0])
  }

  it('rejects tampering', async () => {
    const r = await receipt()
    const forged = r.payload.replace('"80"', '"8"')
    expect(verifyEscrowReceipt({ ...r, payload: forged })).toEqual({
      valid: false,
      error: 'hash_mismatch',
    })
    expect(
      verifyEscrowReceipt({ ...r, payload: forged, payload_sha256: sha256Hex(forged) })
    ).toEqual({ valid: false, error: 'bad_signature' })
    const other = generateEscrowReceiptKeyPair()
    expect(verifyEscrowReceipt({ ...r, public_key: other.publicKey })).toEqual({
      valid: false,
      error: 'key_mismatch',
    })
    expect(verifyEscrowReceipt({ ...r, algorithm: 'none' }).valid).toBe(false)
    expect(verifyEscrowReceipt(null).valid).toBe(false)
  })

  it('verifies offline with the standalone script', async () => {
    const r = await receipt()
    const dir = mkdtempSync(path.join(tmpdir(), 'cps-receipt-'))
    const run = (content: unknown, ...extra: string[]) => {
      const file = path.join(dir, 'r.json')
      writeFileSync(file, JSON.stringify(content))
      return spawnSync(process.execPath, ['scripts/verify-escrow-receipt.mjs', file, ...extra])
        .status
    }
    try {
      expect(run(r)).toBe(0)
      expect(run(r, '--key', r.key_id)).toBe(0)
      expect(run(r, '--key', 'a'.repeat(64))).toBe(1)
      const forged = r.payload.replace('"80"', '"8"')
      expect(run({ ...r, payload: forged, payload_sha256: sha256Hex(forged) })).toBe(1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('normalizes reasons', () => {
    expect(normalizeEscrowReason('  ok\u0000 ')).toEqual({ ok: true, reason: 'ok' })
    expect(normalizeEscrowReason(undefined)).toEqual({ ok: true, reason: null })
    expect(normalizeEscrowReason(5).ok).toBe(false)
    expect(normalizeEscrowReason('x'.repeat(501)).ok).toBe(false)
  })
})
