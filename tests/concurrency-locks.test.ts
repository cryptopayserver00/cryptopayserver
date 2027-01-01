import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma } from '../src/lib/prisma'
import { createPullPaymentClaim } from '../src/lib/payout/claim-pull-payment'
import { refundInvoiceEscrow } from '../src/lib/escrow/refund'
import { releaseInvoiceEscrow } from '../src/lib/escrow/release'
import {
  LOCKED_TX_OPTIONS,
  acquireInvoiceHashLock,
  releaseInvoiceHashLock,
} from '../src/lib/db/row-lock'
import { ESCROW_STATUS, PAYOUT_SOURCE_TYPE, PAYOUT_STATUS } from '../src/packages/constants'

vi.mock('@/packages/web3', () => ({
  WEB3: {
    checkAddress: async () => true,
    getChainIds: () => [],
  },
}))

vi.mock('@/packages/constants/blockchain', () => ({
  CHAINS: {},
  COINS: {},
}))

vi.mock('@/utils/invoice-format', () => ({
  resolveInvoiceTokenDecimals: () => 6,
}))

const hasDb = Boolean(process.env.DATABASE_URL)
const stamp = Date.now()
const slug = `race-${stamp}`
const pullPaymentId = BigInt(800000000000000 + (stamp % 1000000000000))
const invoiceOrderRelease = BigInt(810000000000000 + (stamp % 1000000000000))
const invoiceOrderRefund = BigInt(820000000000000 + (stamp % 1000000000000))
const invoiceOrderHashA = BigInt(830000000000000 + (stamp % 1000000000000))
const invoiceOrderHashB = BigInt(840000000000000 + (stamp % 1000000000000))

let storeId = 0
const createdInvoiceIds: number[] = []

async function insertStore() {
  const store = await prisma.stores.create({
    data: {
      user_id: 1,
      name: 'Race fixture',
      slug,
      currency: 'USD',
      price_source: 'coingecko',
      brand_color: '#000000',
      logo_url: '',
      website: '',
      custom_css_url: '',
      intro: '',
      allow_anyone_create_invoice: 2,
      add_additional_fee_to_invoice: 2,
      invoice_expires_if_not_paid_full_amount: 2,
      invoice_paid_less_than_precent: 0,
      minimum_expiraion_time_for_refund: 0,
      status: 1,
    },
  })
  storeId = store.id
}

async function insertHeldInvoice(orderId: bigint) {
  const invoice = await prisma.invoices.create({
    data: {
      user_id: 1,
      store_id: storeId,
      chain_id: 1,
      network: 2,
      order_id: orderId,
      currency: 'USD',
      amount: 100,
      crypto: 'USDT',
      crypto_amount: 100,
      rate: 1,
      order_status: 'Settled',
      destination_address: 'TRaceFixtureAddress000000000000001',
      paid: 1,
      external_payment_id: 0,
      source_type: 'Invoice',
      status: 1,
      expiration_at: new Date(Date.now() + 86400000),
      escrow_status: ESCROW_STATUS.Held,
      refunded_crypto_amount: 0,
    },
  })
  createdInvoiceIds.push(invoice.id)
  return invoice
}

describe.skipIf(!hasDb)('concurrency row locks', () => {
  beforeAll(async () => {
    await insertStore()
    await prisma.pull_payments.create({
      data: {
        user_id: 1,
        store_id: storeId,
        network: 2,
        pull_payment_id: pullPaymentId,
        name: 'Race pull payment',
        amount: 100,
        currency: 'USD',
        show_auto_approve_claim: 1,
        description: 'race fixture',
        pull_payment_status: 'Active',
        status: 1,
        expiration_at: new Date(Date.now() + 86400000),
      },
    })
  })

  afterAll(async () => {
    await prisma.payouts.deleteMany({ where: { store_id: storeId } })
    await prisma.invoice_escrow_refunds.deleteMany({ where: { store_id: storeId } })
    await prisma.invoice_events.deleteMany({
      where: { invoice_id: { in: createdInvoiceIds } },
    })
    await prisma.invoices.deleteMany({ where: { store_id: storeId } })
    await prisma.pull_payments.deleteMany({ where: { store_id: storeId } })
    await prisma.escrow_settings.deleteMany({ where: { store_id: storeId } })
    await prisma.stores.deleteMany({ where: { id: storeId } })
    await prisma.$disconnect()
  })

  it('accepts only one full pull-payment claim under concurrency', async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        createPullPaymentClaim({
          externalPaymentId: Number(pullPaymentId),
          network: 2,
          chainId: 1,
          address: 'TRaceClaimAddress00000000000000001',
          currency: 'USD',
          crypto: 'USDT',
          amount: 100,
          amountStr: '100.00',
          cryptoAmount: 100,
        })
      )
    )
    const accepted = results.filter((row) => row.ok).length
    const payouts = await prisma.payouts.findMany({
      where: {
        store_id: storeId,
        external_payment_id: pullPaymentId,
        source_type: PAYOUT_SOURCE_TYPE.PullPayment,
        status: 1,
        NOT: { payout_status: PAYOUT_STATUS.Cancelled },
      },
    })
    const total = payouts.reduce((sum, row) => sum + Number(row.amount || 0), 0)
    expect(accepted).toBe(1)
    expect(payouts).toHaveLength(1)
    expect(total).toBe(100)
  })

  it('creates only one escrow release under concurrency', async () => {
    const invoice = await insertHeldInvoice(invoiceOrderRelease)
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        releaseInvoiceEscrow({
          storeId,
          orderId: Number(invoice.order_id),
          releaseId: `rel-${stamp}-${i}`,
          platformAddress: 'TPlatform000000000000000000000001',
          beneficiaryAddress: 'TBeneficiary00000000000000000001',
          createPayouts: true,
          queueSweep: false,
        })
      )
    )
    const succeeded = results.filter((row) => row.ok && !row.idempotent).length
    const payouts = await prisma.payouts.findMany({
      where: {
        store_id: storeId,
        external_payment_id: invoice.order_id,
        source_type: {
          in: [PAYOUT_SOURCE_TYPE.EscrowPlatform, PAYOUT_SOURCE_TYPE.EscrowBeneficiary],
        },
        status: 1,
      },
    })
    const refreshed = await prisma.invoices.findFirst({ where: { id: invoice.id } })
    expect(succeeded).toBe(1)
    expect(payouts).toHaveLength(2)
    expect(refreshed?.escrow_status).toBe(ESCROW_STATUS.Released)
  })

  it('does not refund more than the held escrow remainder under concurrency', async () => {
    const invoice = await insertHeldInvoice(invoiceOrderRefund)
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        refundInvoiceEscrow({
          storeId,
          orderId: Number(invoice.order_id),
          refundId: `ref-${stamp}-${i}`,
          cryptoAmount: '100',
          createPayout: false,
        })
      )
    )
    const succeeded = results.filter((row) => row.ok && !row.idempotent).length
    const refunds = await prisma.invoice_escrow_refunds.findMany({
      where: { store_id: storeId, invoice_id: invoice.id, status: 1 },
    })
    const refunded = refunds.reduce((sum, row) => sum + Number(row.crypto_amount || 0), 0)
    expect(succeeded).toBe(1)
    expect(refunds).toHaveLength(1)
    expect(refunded).toBe(100)
  })

  it('lets only one invoice settle the same chain hash', async () => {
    const hash = `racehash${stamp}`
    const first = await prisma.invoices.create({
      data: {
        user_id: 1,
        store_id: storeId,
        chain_id: 1,
        network: 2,
        order_id: invoiceOrderHashA,
        currency: 'USD',
        amount: 10,
        crypto: 'USDT',
        crypto_amount: 10,
        rate: 1,
        order_status: 'Processing',
        destination_address: 'TRaceHashAddress00000000000000001',
        paid: 2,
        external_payment_id: 0,
        source_type: 'Invoice',
        status: 1,
        expiration_at: new Date(Date.now() + 86400000),
      },
    })
    const second = await prisma.invoices.create({
      data: {
        user_id: 1,
        store_id: storeId,
        chain_id: 1,
        network: 2,
        order_id: invoiceOrderHashB,
        currency: 'USD',
        amount: 10,
        crypto: 'USDT',
        crypto_amount: 10,
        rate: 1,
        order_status: 'Processing',
        destination_address: 'TRaceHashAddress00000000000000002',
        paid: 2,
        external_payment_id: 0,
        source_type: 'Invoice',
        status: 1,
        expiration_at: new Date(Date.now() + 86400000),
      },
    })
    createdInvoiceIds.push(first.id, second.id)

    const settle = (invoiceId: number) =>
      prisma.$transaction(async (tx) => {
        const locked = await acquireInvoiceHashLock(tx, hash)
        if (!locked) return 0
        try {
          const same = await tx.invoices.findFirst({
            where: { hash, status: 1 },
            select: { id: true },
          })
          if (same) return 0
          const updated = await tx.invoices.updateMany({
            where: {
              id: invoiceId,
              order_status: 'Processing',
              status: 1,
              OR: [{ hash: null }, { hash: '' }],
            },
            data: {
              hash,
              order_status: 'Settled',
              paid: 1,
            },
          })
          return updated.count
        } finally {
          await releaseInvoiceHashLock(tx, hash)
        }
      }, LOCKED_TX_OPTIONS)

    const counts = await Promise.all([settle(first.id), settle(second.id), settle(first.id)])
    const settled = await prisma.invoices.findMany({
      where: { store_id: storeId, hash, status: 1 },
    })
    expect(counts.filter((count) => count === 1)).toHaveLength(1)
    expect(settled).toHaveLength(1)
  })
})
