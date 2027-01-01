import Big from 'big.js'
import { prisma } from '@/lib/prisma'
import {
  DEPOSIT_MODE,
  ESCROW_STATUS,
  PAYOUT_SOURCE_TYPE,
  PAYOUT_STATUS,
} from '@/packages/constants'
import { GenerateOrderIDByTime } from '@/utils/number'
import { resolveInvoiceTokenDecimals } from '@/utils/invoice-format'
import { computeEscrowSplit } from './split'
import { getOrCreateEscrowSettings } from './settings'
import { remainingEscrowCryptoAmount } from './remaining'
import { queueDepositSweepJob } from './sweep'
import { assertBeneficiaryAllowed } from './allowlist'
import { isEscrowPayoutsPaused } from './settings'
import { WEB3 } from '@/packages/web3'
import { CHAINS } from '@/packages/constants/blockchain'
import { payoutScreeningGate, screenStoreAddress } from '@/lib/risk/address-screen'
import { LOCKED_TX_OPTIONS, lockInvoiceRow, type TxClient } from '@/lib/db/row-lock'

export type ReleaseEscrowInput = {
  storeId: number
  orderId: number
  releaseId: string
  beneficiaryAddress?: string | null
  platformAddress?: string | null
  createPayouts?: boolean
  /** Optional override; otherwise uses hold snapshot / store default. */
  platformFeeBps?: number | null
  /** When true (default for create2), queue a deposit sweep job after release. */
  queueSweep?: boolean
}

export type ReleaseEscrowResult =
  | { ok: true; invoice: Awaited<ReturnType<typeof prisma.invoices.findFirst>>; idempotent: boolean }
  | { ok: false; message: string }

async function createEscrowPayout(
  tx: TxClient,
  params: {
    userId: number
    storeId: number
    chainId: number
    network: number
    externalPaymentId: number
    address: string
    sourceType: string
    currency: string
    amount: number
    crypto: string
    cryptoAmount: number
    payoutStatus?: string
  }
) {
  const payoutId = GenerateOrderIDByTime()
  const row = await tx.payouts.create({
    data: {
      user_id: params.userId,
      store_id: params.storeId,
      chain_id: params.chainId,
      network: params.network,
      payout_id: payoutId,
      external_payment_id: params.externalPaymentId,
      address: params.address,
      source_type: params.sourceType,
      currency: params.currency,
      amount: params.amount,
      crypto: params.crypto,
      crypto_amount: params.cryptoAmount,
      payout_status: params.payoutStatus || PAYOUT_STATUS.AwaitingPayment,
      status: 1,
    },
  })
  return row
}

export async function releaseInvoiceEscrow(input: ReleaseEscrowInput): Promise<ReleaseEscrowResult> {
  const releaseId = String(input.releaseId || '').trim()
  if (!releaseId || releaseId.length > 128) {
    return { ok: false, message: 'Invalid release_id' }
  }

  const existingByRelease = await prisma.invoices.findFirst({
    where: {
      store_id: input.storeId,
      release_id: releaseId,
      status: 1,
    },
  })
  if (existingByRelease) {
    if (Number(existingByRelease.order_id) !== Number(input.orderId)) {
      return { ok: false, message: 'release_id already used for another invoice' }
    }
    return { ok: true, invoice: existingByRelease, idempotent: true }
  }

  const preview = await prisma.invoices.findFirst({
    where: {
      store_id: input.storeId,
      order_id: input.orderId,
      status: 1,
    },
  })
  if (!preview) {
    return { ok: false, message: 'Invoice not found' }
  }
  if (preview.order_status !== 'Settled' && Number(preview.paid) !== 1) {
    return { ok: false, message: 'Invoice is not settled' }
  }
  if (preview.escrow_status === ESCROW_STATUS.Released) {
    return { ok: true, invoice: preview, idempotent: true }
  }
  if (preview.escrow_status === ESCROW_STATUS.Refunded) {
    return { ok: false, message: 'Invoice escrow already refunded' }
  }
  if (preview.escrow_status !== ESCROW_STATUS.Held) {
    return { ok: false, message: 'Invoice escrow is not held' }
  }

  const ownerId = Number(preview.user_id)
  if (!ownerId) {
    return { ok: false, message: 'Invoice has no owner' }
  }

  const settings = await getOrCreateEscrowSettings(preview.store_id, ownerId)
  if (isEscrowPayoutsPaused(settings)) {
    return { ok: false, message: 'Escrow payouts are paused for this store (emergency pause)' }
  }
  const platformAddress = String(
    input.platformAddress || settings.platform_address || ''
  ).trim()
  const beneficiaryAddress = String(
    input.beneficiaryAddress || preview.beneficiary_address || ''
  ).trim()

  const allowCheck = assertBeneficiaryAllowed({
    beneficiaryAddress,
    requireAllowlist: Number(settings.require_beneficiary_allowlist) === 1,
    allowlist: settings.beneficiary_allowlist,
  })
  if (!allowCheck.ok) {
    return { ok: false, message: allowCheck.message }
  }

  const feeBpsRaw =
    input.platformFeeBps != null && String(input.platformFeeBps).trim() !== ''
      ? Number(input.platformFeeBps)
      : Number(preview.platform_fee_bps ?? settings.platform_fee_bps ?? 2000)
  if (!Number.isFinite(feeBpsRaw) || feeBpsRaw < 0 || feeBpsRaw > 10000) {
    return { ok: false, message: 'platform_fee_bps must be 0–10000' }
  }
  const createPayouts = input.createPayouts !== false
  const previewForceApproval = { platform: false, beneficiary: false }

  if (createPayouts) {
    if (!platformAddress) {
      return { ok: false, message: 'platform_address required to create payouts' }
    }
    if (!beneficiaryAddress) {
      return { ok: false, message: 'beneficiary_address required to create payouts' }
    }
    const platformOk = await WEB3.checkAddress(
      preview.network === 1,
      preview.chain_id as CHAINS,
      platformAddress
    )
    const beneficiaryOk = await WEB3.checkAddress(
      preview.network === 1,
      preview.chain_id as CHAINS,
      beneficiaryAddress
    )
    if (!platformOk) return { ok: false, message: 'Invalid platform_address' }
    if (!beneficiaryOk) return { ok: false, message: 'Invalid beneficiary_address' }

    const platformScreen = payoutScreeningGate(
      await screenStoreAddress({
        network: preview.network,
        chainId: preview.chain_id,
        address: platformAddress,
      })
    )
    if (platformScreen.reject) return { ok: false, message: platformScreen.reject }
    const beneficiaryScreen = payoutScreeningGate(
      await screenStoreAddress({
        network: preview.network,
        chainId: preview.chain_id,
        address: beneficiaryAddress,
      })
    )
    if (beneficiaryScreen.reject) return { ok: false, message: beneficiaryScreen.reject }
    previewForceApproval.platform = platformScreen.forceApproval
    previewForceApproval.beneficiary = beneficiaryScreen.forceApproval
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const locked = await lockInvoiceRow(tx, preview.id)
      if (!locked) {
        return { ok: false as const, message: 'Invoice not found' }
      }

      const racedRelease = await tx.invoices.findFirst({
        where: {
          store_id: input.storeId,
          release_id: releaseId,
          status: 1,
        },
      })
      if (racedRelease) {
        if (Number(racedRelease.order_id) !== Number(input.orderId)) {
          return { ok: false as const, message: 'release_id already used for another invoice' }
        }
        return { ok: true as const, invoice: racedRelease, idempotent: true }
      }

      const invoice = await tx.invoices.findFirst({
        where: { id: preview.id, status: 1 },
      })
      if (!invoice) {
        return { ok: false as const, message: 'Invoice not found' }
      }
      if (invoice.order_status !== 'Settled' && Number(invoice.paid) !== 1) {
        return { ok: false as const, message: 'Invoice is not settled' }
      }
      if (invoice.escrow_status === ESCROW_STATUS.Released) {
        return { ok: true as const, invoice, idempotent: true }
      }
      if (invoice.escrow_status === ESCROW_STATUS.Refunded) {
        return { ok: false as const, message: 'Invoice escrow already refunded' }
      }
      if (invoice.escrow_status !== ESCROW_STATUS.Held) {
        return { ok: false as const, message: 'Invoice escrow is not held' }
      }

      const decimals = resolveInvoiceTokenDecimals(
        invoice.crypto,
        invoice.chain_id,
        invoice.network
      )
      const remainingCrypto = remainingEscrowCryptoAmount(
        invoice.crypto_amount,
        invoice.refunded_crypto_amount,
        decimals
      )
      if (new Big(remainingCrypto).lte(0)) {
        return { ok: false as const, message: 'No remaining escrow amount to release (fully refunded)' }
      }

      const split = computeEscrowSplit(remainingCrypto, feeBpsRaw, decimals)
      const totalCrypto = new Big(String(invoice.crypto_amount ?? 0))
      const remainingFiat = totalCrypto.gt(0)
        ? Number(
            new Big(remainingCrypto).div(totalCrypto).times(invoice.amount).toFixed(2)
          )
        : Number(invoice.amount)
      const fiatPlatform = Number(
        ((remainingFiat * split.platformFeeBps) / 10000).toFixed(2)
      )
      const fiatBeneficiary = Number((remainingFiat - fiatPlatform).toFixed(2))

      let platformPayoutId: bigint | number | null = invoice.platform_payout_id
      let beneficiaryPayoutId: bigint | number | null = invoice.beneficiary_payout_id

      if (createPayouts) {
        const platformPayout = await createEscrowPayout(tx, {
          userId: ownerId,
          storeId: invoice.store_id,
          chainId: invoice.chain_id,
          network: invoice.network,
          externalPaymentId: Number(invoice.order_id),
          address: platformAddress,
          sourceType: PAYOUT_SOURCE_TYPE.EscrowPlatform,
          currency: invoice.currency,
          amount: fiatPlatform,
          crypto: invoice.crypto,
          cryptoAmount: Number(split.platformCryptoAmount),
          payoutStatus: previewForceApproval.platform
            ? PAYOUT_STATUS.AwaitingApproval
            : PAYOUT_STATUS.AwaitingPayment,
        })
        const beneficiaryPayout = await createEscrowPayout(tx, {
          userId: ownerId,
          storeId: invoice.store_id,
          chainId: invoice.chain_id,
          network: invoice.network,
          externalPaymentId: Number(invoice.order_id),
          address: beneficiaryAddress,
          sourceType: PAYOUT_SOURCE_TYPE.EscrowBeneficiary,
          currency: invoice.currency,
          amount: fiatBeneficiary,
          crypto: invoice.crypto,
          cryptoAmount: Number(split.beneficiaryCryptoAmount),
          payoutStatus: previewForceApproval.beneficiary
            ? PAYOUT_STATUS.AwaitingApproval
            : PAYOUT_STATUS.AwaitingPayment,
        })
        platformPayoutId = platformPayout.payout_id
        beneficiaryPayoutId = beneficiaryPayout.payout_id
      }

      const claimed = await tx.invoices.updateMany({
        where: {
          id: invoice.id,
          status: 1,
          escrow_status: ESCROW_STATUS.Held,
        },
        data: {
          escrow_status: ESCROW_STATUS.Released,
          release_id: releaseId,
          beneficiary_address: beneficiaryAddress || invoice.beneficiary_address,
          platform_fee_bps: split.platformFeeBps,
          platform_crypto_amount: Number(split.platformCryptoAmount),
          beneficiary_crypto_amount: Number(split.beneficiaryCryptoAmount),
          released_at: new Date(),
          platform_payout_id: platformPayoutId != null ? BigInt(platformPayoutId) : null,
          beneficiary_payout_id: beneficiaryPayoutId != null ? BigInt(beneficiaryPayoutId) : null,
          deposit_mode: invoice.deposit_mode || DEPOSIT_MODE.Fixed,
        },
      })
      if (claimed.count === 0) {
        throw new Error('Invoice escrow is not held')
      }

      const updated = await tx.invoices.findFirst({
        where: { id: invoice.id, status: 1 },
      })
      return { ok: true as const, invoice: updated, idempotent: false }
    }, LOCKED_TX_OPTIONS)

    if (!result.ok) {
      return result
    }

    const updated = result.invoice
    const shouldQueueSweep =
      updated &&
      input.queueSweep !== false &&
      (updated.deposit_mode === DEPOSIT_MODE.Create2 ||
        preview.deposit_mode === DEPOSIT_MODE.Create2)
    if (shouldQueueSweep && updated) {
      await queueDepositSweepJob({ storeId: input.storeId, invoice: updated })
    }

    return result
  } catch (e: unknown) {
    const raced = await prisma.invoices.findFirst({
      where: { store_id: input.storeId, release_id: releaseId, status: 1 },
    })
    if (raced) {
      return { ok: true, invoice: raced, idempotent: true }
    }
    throw e
  }
}
