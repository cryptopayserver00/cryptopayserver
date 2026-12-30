import { randomBytes } from 'crypto'
import type { NextApiRequest } from 'next'
import Big from 'big.js'
import type { escrow_decisions, invoice_escrow_refunds, invoices } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { decryptSecret, encryptSecret } from '@/lib/crypto/secrets'
import { resolveActorEmail, writeOperationLog } from '@/lib/audit/write-operation-log'
import type { AuthOrApiKeyContext } from '@/lib/auth/api-key'
import { AUDIT_ACTION, AUDIT_CATEGORY } from '@/packages/constants/audit'
import { SITE_URL } from '@/packages/constants/general'
import { CHAINNAMES, CHAINS } from '@/packages/constants/blockchain/chain'
import {
  ESCROW_RECEIPT_ALGORITHM,
  ESCROW_RECEIPT_FORMAT,
  escrowReceiptPath,
  escrowReceiptPublicKey,
  generateEscrowReceiptKeyPair,
  normalizeEscrowReason,
  signEscrowReceipt,
  type EscrowDecisionType,
  type EscrowReceiptEnvelope,
  type EscrowReceiptPayload,
  type EscrowReceiptPayout,
} from '@/utils/escrow-receipt'

export type EscrowActor = {
  type: 'session' | 'api_key'
  userId: number | null
  apiKeyId: number | null
  label: string | null
  role: string | null
}

export async function resolveEscrowActor(
  auth: AuthOrApiKeyContext,
  role?: string | null
): Promise<EscrowActor> {
  if (auth.via === 'api_key') {
    const apiKeyId = auth.apiKeyId ?? null
    let label: string | null = null
    if (apiKeyId) {
      try {
        const row = await prisma.api_key_settings.findFirst({
          where: { id: apiKeyId, store_id: auth.storeId },
          select: { label: true },
        })
        label = row?.label || null
      } catch (e) {
        console.error('[escrow-decision] api key label lookup failed', e)
      }
    }
    return { type: 'api_key', userId: null, apiKeyId, label, role: null }
  }
  const userId = auth.actorUserId ?? null
  return {
    type: 'session',
    userId,
    apiKeyId: null,
    label: await resolveActorEmail(userId),
    role: role || null,
  }
}

export function describeEscrowActor(actor: EscrowActor): string {
  if (actor.type === 'api_key') {
    const id = `api-key:#${actor.apiKeyId ?? '?'}`
    return actor.label ? `${id} (${actor.label})` : id
  }
  return actor.label || `user:#${actor.userId ?? '?'}`
}

/** Dashboard actions always need a reason; API calls only when the store requires it. */
export async function validateEscrowReason(
  auth: Pick<AuthOrApiKeyContext, 'via' | 'storeId'>,
  raw: unknown
): Promise<{ ok: true; reason: string | null } | { ok: false; message: string }> {
  const parsed = normalizeEscrowReason(raw)
  if (!parsed.ok || parsed.reason) return parsed
  if (auth.via === 'session') return { ok: false, message: 'reason is required' }
  const settings = await prisma.escrow_settings.findFirst({
    where: { store_id: auth.storeId, status: 1 },
    select: { require_api_reason: true },
  })
  if (settings?.require_api_reason === 1) {
    return { ok: false, message: 'reason is required for this store' }
  }
  return parsed
}

type SigningKey = { keyId: string; publicKey: string; privateKey: string }

async function createSigningKey(storeId: number): Promise<SigningKey> {
  const pair = generateEscrowReceiptKeyPair()
  try {
    await prisma.escrow_receipt_keys.create({
      data: {
        store_id: storeId,
        active_store_id: storeId,
        key_id: pair.keyId,
        public_key: pair.publicKey,
        private_key: encryptSecret(pair.privateKey),
        status: 1,
      },
    })
    return pair
  } catch (e) {
    // Another request created the store key first.
    const raced = await prisma.escrow_receipt_keys.findUnique({
      where: { active_store_id: storeId },
    })
    if (!raced) throw e
    return {
      keyId: raced.key_id,
      publicKey: raced.public_key,
      privateKey: decryptSecret(raced.private_key),
    }
  }
}

export async function getOrCreateReceiptSigningKey(storeId: number): Promise<SigningKey> {
  const row = await prisma.escrow_receipt_keys.findUnique({
    where: { active_store_id: storeId },
  })
  if (!row) return createSigningKey(storeId)

  try {
    const privateKey = decryptSecret(row.private_key)
    if (escrowReceiptPublicKey(privateKey) === row.public_key) {
      return { keyId: row.key_id, publicKey: row.public_key, privateKey }
    }
  } catch (e) {
    console.error('[escrow-decision] receipt key unreadable; rotating', row.key_id, e)
  }

  // Unreadable key (e.g. ENCRYPTION_KEY changed): keep its public half for old receipts.
  encryptSecret('probe')
  await prisma.escrow_receipt_keys.updateMany({
    where: { id: row.id, active_store_id: storeId },
    data: { active_store_id: null, status: 2 },
  })
  return createSigningKey(storeId)
}

export async function listReceiptPublicKeys(storeId: number) {
  const rows = await prisma.escrow_receipt_keys.findMany({
    where: { store_id: storeId },
    orderBy: { id: 'desc' },
    select: { key_id: true, public_key: true, status: true, created_at: true },
  })
  return rows.map((row) => ({
    keyId: row.key_id,
    publicKey: row.public_key,
    algorithm: ESCROW_RECEIPT_ALGORITHM,
    active: row.status === 1,
    createdAt: row.created_at,
  }))
}

/** Mirrors USER_ROLE in packages/constants/store. */
const BUILT_IN_ROLES = ['Owner', 'Manager', 'Employee', 'Guest']

function publicRole(actor: EscrowActor): string | null {
  if (actor.type !== 'session') return null
  // Custom role names are internal; only built-in roles go on the shared receipt.
  return actor.role && BUILT_IN_ROLES.includes(actor.role) ? actor.role : 'Staff'
}

/** Plain decimal text without exponent notation. */
function decimal(value: string | number | null | undefined): string {
  try {
    return new Big(String(value ?? 0)).toFixed()
  } catch {
    return String(value ?? 0)
  }
}

function chainName(chainId: number): string {
  const key = CHAINS[chainId] as keyof typeof CHAINNAMES | undefined
  return (key && CHAINNAMES[key]) || String(chainId)
}

function idOrNull(value: bigint | number | null | undefined): string | null {
  return value == null ? null : String(value)
}

function isoOrNull(value: Date | null | undefined): string | null {
  return value ? new Date(value).toISOString() : null
}

type DecisionBase = {
  invoice: invoices
  actor: EscrowActor
  reason: string | null
  req?: NextApiRequest | null
}

export type RecordDecisionInput =
  | (DecisionBase & { type: 'release'; platformAddress?: string | null })
  | (DecisionBase & { type: 'refund'; refund: invoice_escrow_refunds; full: boolean })

export function buildReceiptPayload(params: {
  input: RecordDecisionInput
  receiptId: string
  storeName: string
  decidedAt: Date
  platformAddress: string | null
  previousHash: string | null
}): EscrowReceiptPayload {
  const { input } = params
  const { invoice, actor } = input
  const fmt = decimal

  let payouts: EscrowReceiptPayout[]
  let amount: string
  if (input.type === 'release') {
    const platform = fmt(invoice.platform_crypto_amount)
    const beneficiary = fmt(invoice.beneficiary_crypto_amount)
    amount = fmt(new Big(platform).plus(beneficiary).toFixed())
    payouts = [
      {
        role: 'platform',
        amount: platform,
        address: params.platformAddress,
        payout_id: idOrNull(invoice.platform_payout_id),
      },
      {
        role: 'beneficiary',
        amount: beneficiary,
        address: invoice.beneficiary_address || null,
        payout_id: idOrNull(invoice.beneficiary_payout_id),
      },
    ]
  } else {
    amount = fmt(input.refund.crypto_amount)
    payouts = [
      {
        role: 'refund',
        amount,
        address: input.refund.refund_address || null,
        payout_id: idOrNull(input.refund.payout_id),
      },
    ]
  }

  return {
    format: ESCROW_RECEIPT_FORMAT,
    receipt_id: params.receiptId,
    type: input.type,
    phase: input.type === 'refund' ? input.refund.phase || 'held' : 'held',
    operation_id:
      input.type === 'refund' ? input.refund.refund_id : String(invoice.release_id || ''),
    key_id: '',
    issuer: SITE_URL || null,
    store: { id: invoice.store_id, name: params.storeName },
    invoice: {
      order_id: String(invoice.order_id),
      chain_id: invoice.chain_id,
      chain: chainName(invoice.chain_id),
      network: invoice.network === 1 ? 'mainnet' : 'testnet',
      crypto: invoice.crypto,
      crypto_amount: fmt(invoice.crypto_amount),
      fiat_amount: new Big(decimal(invoice.amount)).toFixed(2),
      fiat_currency: invoice.currency,
      payment_tx: invoice.hash || null,
      paid_from: invoice.from_address || null,
      paid_to: invoice.to_address || invoice.destination_address || null,
      held_at: isoOrNull(invoice.held_at),
    },
    decision: {
      decided_at: params.decidedAt.toISOString(),
      channel: actor.type === 'api_key' ? 'api' : 'dashboard',
      role: publicRole(actor),
      reason: input.reason,
    },
    amount,
    platform_fee_bps: input.type === 'release' ? (invoice.platform_fee_bps ?? null) : null,
    full_refund: input.type === 'refund' ? input.full : null,
    payouts,
    previous_receipt_sha256: params.previousHash,
  }
}

async function resolvePlatformAddress(
  invoice: invoices,
  override?: string | null
): Promise<string | null> {
  if (invoice.platform_payout_id != null) {
    const payout = await prisma.payouts.findFirst({
      where: { store_id: invoice.store_id, payout_id: invoice.platform_payout_id },
      select: { address: true },
    })
    if (payout?.address) return payout.address
  }
  const explicit = String(override || '').trim()
  if (explicit) return explicit.slice(0, 256)
  const settings = await prisma.escrow_settings.findFirst({
    where: { store_id: invoice.store_id, status: 1 },
    select: { platform_address: true },
  })
  return settings?.platform_address || null
}

/**
 * Persist who decided, when, and why, issue the signed receipt, and write the audit row.
 * The escrow change is already committed, so failures are logged and never thrown.
 */
export async function recordEscrowDecision(
  input: RecordDecisionInput
): Promise<escrow_decisions | null> {
  const { invoice, actor, reason } = input
  const operationId =
    input.type === 'refund' ? input.refund.refund_id : String(invoice.release_id || '')
  const phase = input.type === 'refund' ? input.refund.phase || 'held' : 'held'
  const decidedAt =
    (input.type === 'refund' ? input.refund.created_at : invoice.released_at) || new Date()

  let row: escrow_decisions | null = null
  try {
    const [key, store, previous, platformAddress] = await Promise.all([
      getOrCreateReceiptSigningKey(invoice.store_id),
      prisma.stores.findFirst({ where: { id: invoice.store_id }, select: { name: true } }),
      prisma.escrow_decisions.findFirst({
        where: { invoice_id: invoice.id, status: 1 },
        orderBy: { id: 'desc' },
        select: { receipt_hash: true },
      }),
      input.type === 'release'
        ? resolvePlatformAddress(invoice, input.platformAddress)
        : Promise.resolve(null),
    ])
    const receiptId = randomBytes(16).toString('hex')
    const envelope = signEscrowReceipt(
      buildReceiptPayload({
        input,
        receiptId,
        storeName: store?.name || '',
        decidedAt,
        platformAddress,
        previousHash: previous?.receipt_hash || null,
      }),
      key.privateKey
    )
    row = await prisma.escrow_decisions.create({
      data: {
        store_id: invoice.store_id,
        invoice_id: invoice.id,
        order_id: invoice.order_id,
        decision_type: input.type,
        operation_id: operationId,
        phase,
        actor_type: actor.type,
        actor_user_id: actor.userId,
        actor_api_key_id: actor.apiKeyId,
        actor_label: actor.label ? actor.label.slice(0, 255) : null,
        actor_role: actor.role ? actor.role.slice(0, 191) : null,
        reason,
        decided_at: decidedAt,
        receipt_id: receiptId,
        receipt_payload: envelope.payload,
        receipt_hash: envelope.payload_sha256,
        receipt_signature: envelope.signature,
        receipt_key_id: envelope.key_id,
        receipt_public_key: envelope.public_key,
        status: 1,
      },
    })
  } catch (e) {
    console.error('[escrow-decision] failed to record decision', String(invoice.order_id), e)
  }

  const verb = input.type === 'release' ? 'Released escrow' : 'Refunded escrow'
  await writeOperationLog({
    storeId: invoice.store_id,
    actorUserId: actor.userId,
    actorEmail: actor.type === 'api_key' ? describeEscrowActor(actor) : actor.label,
    action: input.type === 'release' ? AUDIT_ACTION.ESCROW_RELEASE : AUDIT_ACTION.ESCROW_REFUND,
    category: AUDIT_CATEGORY.ESCROW,
    resourceType: 'invoice',
    resourceId: String(invoice.order_id),
    summary: `${verb} on invoice #${invoice.order_id}${reason ? `: ${reason}` : ''}`,
    // Key names avoid "api_key"/"token": writeOperationLog redacts those.
    metadata: {
      channel: actor.type,
      credentialId: actor.apiKeyId,
      credentialLabel: actor.type === 'api_key' ? actor.label : null,
      role: actor.role,
      reason,
      decidedAt: decidedAt.toISOString(),
      crypto: invoice.crypto,
      chainId: invoice.chain_id,
      network: invoice.network,
      ...(input.type === 'release'
        ? {
            releaseId: operationId,
            beneficiaryAddress: invoice.beneficiary_address,
            platformFeeBps: invoice.platform_fee_bps,
            platformCryptoAmount: invoice.platform_crypto_amount,
            beneficiaryCryptoAmount: invoice.beneficiary_crypto_amount,
            platformPayoutId: idOrNull(invoice.platform_payout_id),
            beneficiaryPayoutId: idOrNull(invoice.beneficiary_payout_id),
          }
        : {
            refundId: operationId,
            phase,
            full: input.full,
            cryptoAmount: input.refund.crypto_amount,
            refundAddress: input.refund.refund_address,
            refundPayoutId: idOrNull(input.refund.payout_id),
          }),
      receiptId: row?.receipt_id ?? null,
      receiptSha256: row?.receipt_hash ?? null,
    },
    req: input.req,
  })

  return row
}

export async function findEscrowDecision(
  storeId: number,
  type: EscrowDecisionType,
  operationId: string | null | undefined
): Promise<escrow_decisions | null> {
  if (!operationId) return null
  try {
    return await prisma.escrow_decisions.findFirst({
      where: { store_id: storeId, decision_type: type, operation_id: operationId, status: 1 },
    })
  } catch (e) {
    console.error('[escrow-decision] lookup failed', e)
    return null
  }
}

export function escrowReceiptUrl(receiptId: string): string {
  return `${SITE_URL}${escrowReceiptPath(receiptId)}`
}

export function decisionReceiptEnvelope(row: escrow_decisions): EscrowReceiptEnvelope {
  return {
    format: ESCROW_RECEIPT_FORMAT,
    algorithm: ESCROW_RECEIPT_ALGORITHM,
    key_id: row.receipt_key_id,
    public_key: row.receipt_public_key,
    payload: row.receipt_payload,
    payload_sha256: row.receipt_hash,
    signature: row.receipt_signature,
  }
}

/** Fields added to release/refund API responses. */
export function decisionResponseFields(row: escrow_decisions | null) {
  return {
    reason: row?.reason ?? null,
    decidedAt: row?.decided_at ?? null,
    receiptId: row?.receipt_id ?? null,
    receiptUrl: row ? escrowReceiptUrl(row.receipt_id) : null,
    receiptSha256: row?.receipt_hash ?? null,
  }
}

/** Webhook extras. Operator identity stays out: notification_url is set per invoice. */
export function decisionWebhookFields(
  row: escrow_decisions | null,
  actor: EscrowActor,
  reason: string | null
): Record<string, unknown> {
  return {
    decision_channel: actor.type === 'api_key' ? 'api' : 'dashboard',
    decision_reason: reason ?? undefined,
    decided_at: row ? row.decided_at.toISOString() : undefined,
    receipt_id: row?.receipt_id,
    receipt_url: row ? escrowReceiptUrl(row.receipt_id) : undefined,
    receipt_sha256: row?.receipt_hash,
  }
}

export function decisionEmailVars(row: escrow_decisions | null, reason: string | null) {
  return {
    // A '<' in the body switches delivery to HTML, so keep markup out of this value.
    Reason: (reason || '').replace(/[<>]/g, ''),
    ReceiptUrl: row ? escrowReceiptUrl(row.receipt_id) : '',
  }
}

export function decisionEventSuffix(actor: EscrowActor, reason: string | null): string {
  return ` by ${describeEscrowActor(actor)}${reason ? ` — ${reason}` : ''}`
}

export function serializeEscrowDecision(row: escrow_decisions) {
  return {
    id: row.id,
    type: row.decision_type,
    operationId: row.operation_id,
    phase: row.phase,
    actorType: row.actor_type,
    actorUserId: row.actor_user_id,
    actorApiKeyId: row.actor_api_key_id,
    actorLabel: row.actor_label,
    actorRole: row.actor_role,
    reason: row.reason,
    decidedAt: row.decided_at,
    receiptId: row.receipt_id,
    receiptPath: escrowReceiptPath(row.receipt_id),
    receiptUrl: escrowReceiptUrl(row.receipt_id),
    receipt: decisionReceiptEnvelope(row),
  }
}

/** Live payout state for the payouts named in a receipt (not covered by the signature). */
export async function loadReceiptPayouts(row: escrow_decisions) {
  let payload: EscrowReceiptPayload
  try {
    payload = JSON.parse(row.receipt_payload)
  } catch {
    return []
  }
  const linked = (payload.payouts || []).filter((p) => p.payout_id && /^\d+$/.test(p.payout_id))
  if (linked.length === 0) return []
  const rows = await prisma.payouts.findMany({
    where: {
      store_id: row.store_id,
      external_payment_id: row.order_id,
      payout_id: { in: linked.map((p) => BigInt(p.payout_id as string)) },
      status: 1,
    },
    select: { payout_id: true, payout_status: true, tx: true },
  })
  return linked.flatMap((p) => {
    const hit = rows.find((r) => String(r.payout_id) === p.payout_id)
    return hit
      ? [{ role: p.role, payoutId: p.payout_id, status: hit.payout_status, tx: hit.tx || null }]
      : []
  })
}

/** Escrow summary for the buyer's checkout page, only when the store opted in. */
export async function loadCheckoutEscrowSummary(invoice: {
  id: number
  store_id: number
  escrow_status: string
}) {
  if (!['held', 'released', 'refunded'].includes(invoice.escrow_status)) return null
  try {
    const settings = await prisma.escrow_settings.findFirst({
      where: { store_id: invoice.store_id, status: 1 },
      select: { share_receipts_on_checkout: true },
    })
    if (settings?.share_receipts_on_checkout !== 1) return null
    const rows = await prisma.escrow_decisions.findMany({
      where: { invoice_id: invoice.id, store_id: invoice.store_id, status: 1 },
      orderBy: { id: 'asc' },
      select: { receipt_id: true, decision_type: true, decided_at: true },
    })
    return {
      status: invoice.escrow_status,
      receipts: rows.map((row) => ({
        receiptId: row.receipt_id,
        type: row.decision_type,
        decidedAt: row.decided_at,
      })),
    }
  } catch (e) {
    console.error('[escrow-decision] checkout summary failed', e)
    return null
  }
}
