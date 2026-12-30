import { prisma } from '@/lib/prisma'
import { PAYOUT_SOURCE_TYPE } from '@/packages/constants'
import { serializeEscrowDecision } from './decision'

/** Build a single-order escrow reconciliation chain for ops / merchant finance. */
export async function buildEscrowReconciliation(params: {
  storeId: number
  orderId: number
}) {
  const invoice = await prisma.invoices.findFirst({
    where: {
      store_id: params.storeId,
      order_id: params.orderId,
      status: 1,
    },
  })
  if (!invoice) {
    return { ok: false as const, message: 'Invoice not found' }
  }

  const [sweepJobs, refunds, events, payouts, sweepProposals, decisions] = await Promise.all([
    prisma.deposit_sweep_jobs.findMany({
      where: { store_id: params.storeId, order_id: invoice.order_id, status: 1 },
      orderBy: { id: 'asc' },
    }),
    prisma.invoice_escrow_refunds.findMany({
      where: { store_id: params.storeId, invoice_id: invoice.id, status: 1 },
      orderBy: { id: 'asc' },
    }),
    prisma.invoice_events.findMany({
      where: { invoice_id: invoice.id, status: 1 },
      orderBy: { id: 'asc' },
      take: 100,
    }),
    prisma.payouts.findMany({
      where: {
        store_id: params.storeId,
        external_payment_id: invoice.order_id,
        status: 1,
        source_type: {
          in: [
            PAYOUT_SOURCE_TYPE.EscrowPlatform,
            PAYOUT_SOURCE_TYPE.EscrowBeneficiary,
            PAYOUT_SOURCE_TYPE.EscrowRefund,
          ],
        },
      },
      orderBy: { id: 'asc' },
    }),
    prisma.deposit_sweep_proposals.findMany({
      where: {
        store_id: params.storeId,
        order_id: invoice.order_id,
        status: 1,
      },
      orderBy: { id: 'asc' },
    }),
    prisma.escrow_decisions.findMany({
      where: { store_id: params.storeId, invoice_id: invoice.id, status: 1 },
      orderBy: { id: 'asc' },
    }),
  ])

  const proposals =
    payouts.length > 0
      ? await prisma.payout_tx_proposals.findMany({
          where: {
            store_id: params.storeId,
            payout_id: { in: payouts.map((p) => p.payout_id) },
            status: 1,
          },
          orderBy: { id: 'asc' },
        })
      : []

  return {
    ok: true as const,
    data: {
      orderId: invoice.order_id,
      chainId: invoice.chain_id,
      network: invoice.network,
      orderStatus: invoice.order_status,
      escrowStatus: invoice.escrow_status,
      crypto: invoice.crypto,
      cryptoAmount: invoice.crypto_amount,
      amount: invoice.amount,
      currency: invoice.currency,
      deposit: {
        mode: invoice.deposit_mode,
        address: invoice.destination_address,
        salt: invoice.deposit_salt,
        factory: invoice.deposit_factory,
        deployed: invoice.deposit_deployed === 1,
        paymentHash: invoice.hash,
        fromAddress: invoice.from_address,
        toAddress: invoice.to_address,
      },
      hold: {
        heldAt: invoice.held_at,
        platformFeeBps: invoice.platform_fee_bps,
        beneficiaryAddress: invoice.beneficiary_address,
      },
      release: {
        releaseId: invoice.release_id,
        releasedAt: invoice.released_at,
        platformCryptoAmount: invoice.platform_crypto_amount,
        beneficiaryCryptoAmount: invoice.beneficiary_crypto_amount,
        platformPayoutId: invoice.platform_payout_id,
        beneficiaryPayoutId: invoice.beneficiary_payout_id,
      },
      refunds: {
        refundedAt: invoice.refunded_at,
        refundedCryptoAmount: invoice.refunded_crypto_amount,
        refundPayoutId: invoice.refund_payout_id,
        rows: refunds.map((row) => ({
          id: row.id,
          refundId: row.refund_id,
          phase: row.phase,
          cryptoAmount: row.crypto_amount,
          amount: row.amount,
          refundAddress: row.refund_address,
          payoutId: row.payout_id,
          createdAt: row.created_at,
        })),
      },
      sweepJobs: sweepJobs.map((job) => ({
        id: job.id,
        jobStatus: job.job_status,
        depositAddress: job.deposit_address,
        depositSalt: job.deposit_salt,
        txHash: job.tx_hash,
        lastError: job.last_error,
        createdAt: job.created_at,
        updatedAt: job.updated_at,
      })),
      sweepProposals: sweepProposals.map((row) => ({
        id: row.id,
        sweepJobId: row.sweep_job_id,
        step: row.step,
        proposalStatus: row.proposal_status,
        threshold: row.threshold,
        fromAddress: row.from_address,
        functionSelector: row.function_selector,
        tx: row.tx,
        lastError: row.last_error,
        createdAt: row.created_at,
      })),
      payouts: payouts.map((p) => ({
        payoutId: p.payout_id,
        sourceType: p.source_type,
        address: p.address,
        crypto: p.crypto,
        cryptoAmount: p.crypto_amount,
        amount: p.amount,
        payoutStatus: p.payout_status,
        tx: p.tx,
        createdAt: p.created_at,
      })),
      multisigProposals: proposals.map((row) => ({
        id: row.id,
        payoutId: row.payout_id,
        proposalStatus: row.proposal_status,
        threshold: row.threshold,
        tx: row.tx,
        lastError: row.last_error,
      })),
      decisions: decisions.map(serializeEscrowDecision),
      events: events.map((ev) => ({
        id: ev.id,
        message: ev.message,
        createdAt: ev.created_at,
      })),
    },
  }
}
