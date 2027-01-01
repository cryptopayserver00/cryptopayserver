import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { prisma } from '../src/lib/prisma'
import { createPullPaymentClaim } from '../src/lib/payout/claim-pull-payment'
import { closeOpenPayoutProposals } from '../src/lib/payout/cancel-proposals'
import {
  PAYOUT_PROPOSAL_STATUS,
  PAYOUT_STATUS,
  PULL_PAYMENT_STATUS,
} from '../src/packages/constants'

const sendCalls: string[] = []

vi.mock('@/packages/web3', () => ({
  WEB3: {
    checkAddress: async () => true,
    getChainIds: () => [728126428],
  },
}))

vi.mock('@/utils/web3', () => ({
  FindTokenByChainIdsAndSymbol: () => ({
    isMainCoin: true,
    contractAddress: '',
    decimals: 6,
  }),
}))

vi.mock('@/packages/constants/blockchain', () => ({
  CHAINS: { TRON: 728126428 },
  COINS: {},
}))

vi.mock('@/packages/web3/chain/tron', () => ({
  TRON: {
    buildUnsignedTransfer: async (_mainnet: boolean, req: { value: string }) => ({
      txID: `unsigned-${req.value}`,
      raw_data: { contract: [{ parameter: { value: { amount: req.value } } }] },
    }),
    multiSignTransfer: async (_mainnet: boolean, tx: unknown) => tx,
    broadcastSignedTransaction: async (_mainnet: boolean, tx: any) => {
      sendCalls.push(String(tx?.raw_data?.contract?.[0]?.parameter?.value?.amount || ''))
      return `txhash-${sendCalls.length}-${Date.now()}`
    },
  },
}))

const hasDb = Boolean(process.env.DATABASE_URL)
const stamp = Date.now()
const slug = `multisig-cancel-${stamp}`
const pullPaymentId = BigInt(870000000000000 + (stamp % 1000000000000))
const TRON_CHAIN_ID = 728126428

let storeId = 0
const createdPayoutIds: number[] = []

describe.skipIf(!hasDb)('cancelled multisig payouts', () => {
  beforeAll(async () => {
    const store = await prisma.stores.create({
      data: {
        user_id: 1,
        name: 'Multisig cancel fixture',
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
    await prisma.payout_settings.create({
      data: {
        user_id: 1,
        store_id: storeId,
        chain_id: TRON_CHAIN_ID,
        network: 2,
        show_approve_payout_process: 1,
        interval: 0,
        fee_block_target: 1,
        threshold: 0,
        payout_mode: 'multisig',
        multisig_permission_id: 2,
        multisig_threshold: 1,
        multisig_signers: '[]',
        auto_send: 2,
        status: 1,
      },
    })
    await prisma.pull_payments.create({
      data: {
        user_id: 1,
        store_id: storeId,
        network: 2,
        pull_payment_id: pullPaymentId,
        name: 'Multisig cancel pull payment',
        amount: 100,
        currency: 'USD',
        show_auto_approve_claim: 1,
        description: 'cancel',
        pull_payment_status: PULL_PAYMENT_STATUS.Active,
        status: 1,
        expiration_at: new Date(Date.now() + 86400000),
      },
    })
  })

  afterAll(async () => {
    if (createdPayoutIds.length) {
      await prisma.payouts.deleteMany({ where: { id: { in: createdPayoutIds } } })
    }
    await prisma.payout_tx_proposals.deleteMany({ where: { store_id: storeId } })
    await prisma.payouts.deleteMany({ where: { store_id: storeId } })
    await prisma.pull_payments.deleteMany({ where: { store_id: storeId } })
    await prisma.payout_settings.deleteMany({ where: { store_id: storeId } })
    if (storeId) {
      await prisma.stores.deleteMany({ where: { id: storeId } })
    }
  })

  it('closes the proposal on cancel and refuses sign or broadcast', async () => {
    const { proposeTronMultisigPayout, signTronMultisigProposal, broadcastTronMultisigProposal } =
      await import('../src/lib/payout/multisig-tron')

    const firstClaim = await createPullPaymentClaim({
      externalPaymentId: Number(pullPaymentId),
      network: 2,
      chainId: TRON_CHAIN_ID,
      address: 'TCancelClaimAddr00000000000000001',
      currency: 'USD',
      crypto: 'TRX',
      amount: 100,
      amountStr: '100',
      cryptoAmount: 100,
    })
    expect(firstClaim.ok).toBe(true)
    if (!firstClaim.ok) return
    createdPayoutIds.push(firstClaim.payout.id)

    const proposed = await proposeTronMultisigPayout({
      storeId,
      userId: 1,
      payoutDbId: firstClaim.payout.id,
      fromAddress: 'TCancelFromAddr000000000000000001',
    })
    expect(proposed.ok).toBe(true)
    if (!proposed.ok) return

    await prisma.payouts.updateMany({
      where: { id: firstClaim.payout.id, payout_status: PAYOUT_STATUS.InProgress },
      data: { payout_status: PAYOUT_STATUS.Cancelled },
    })
    await closeOpenPayoutProposals(prisma, [firstClaim.payout.payout_id])

    const proposal = await prisma.payout_tx_proposals.findFirst({
      where: { id: proposed.proposal.id },
    })
    expect(proposal?.proposal_status).toBe(PAYOUT_PROPOSAL_STATUS.Cancelled)

    const signed = await signTronMultisigProposal({
      storeId,
      proposalId: proposed.proposal.id,
      signerAddress: 'TCancelSigner00000000000000000001',
      privateKey: '11'.repeat(32),
    })
    expect(signed.ok).toBe(false)

    const broadcast = await broadcastTronMultisigProposal({
      storeId,
      proposalId: proposed.proposal.id,
    })
    expect(broadcast.ok).toBe(false)
    expect(sendCalls).toHaveLength(0)

    const secondClaim = await createPullPaymentClaim({
      externalPaymentId: Number(pullPaymentId),
      network: 2,
      chainId: TRON_CHAIN_ID,
      address: 'TCancelClaimAddr00000000000000002',
      currency: 'USD',
      crypto: 'TRX',
      amount: 100,
      amountStr: '100',
      cryptoAmount: 100,
    })
    expect(secondClaim.ok).toBe(true)
    if (!secondClaim.ok) return
    createdPayoutIds.push(secondClaim.payout.id)

    const reproposeCancelled = await proposeTronMultisigPayout({
      storeId,
      userId: 1,
      payoutDbId: firstClaim.payout.id,
      fromAddress: 'TCancelFromAddr000000000000000001',
    })
    expect(reproposeCancelled.ok).toBe(false)
  })
})
