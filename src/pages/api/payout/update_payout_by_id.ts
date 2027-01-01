import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  AUDIT_ACTION,
  AUDIT_CATEGORY,
  EMAIL_RULE_TRIGGER,
  NOTIFICATION_SETTING_ID,
  NOTIFICATION_TYPE,
  PAYOUT_SOURCE_TYPE,
  PAYOUT_STATUS,
  PULL_PAYMENT_STATUS,
} from '@/packages/constants'
import { writeOperationLog, resolveActorEmail } from '@/lib/audit/write-operation-log'
import { createStoreNotification } from '@/lib/notifications/notify'
import { deliverEmailRules } from '@/lib/email/deliver-rules'
import { prisma } from '@/lib/prisma'
import {
  forbidden,
  getStoreAccess,
  rateLimit,
  requireAccountPassword,
  requireAuth,
  STORE_PERMISSION,
  storeAccessHasPermission,
} from '@/lib/auth'
import { verifyPayoutOnChain } from '@/lib/payout/verify-on-chain'
import { assertPayoutAllowedUnderEscrowPolicy } from '@/lib/escrow/policy'
import { deliverInvoiceEventWebhooks } from '@/lib/escrow/notify'
import { INVOICE_WEBHOOK_EVENT } from '@/lib/invoice/webhook-payload'
import { BigAdd, BigGte, BigIsPositive, RoundToTokenDecimals } from '@/utils/number'
import { resolveInvoiceCryptoDecimals } from '@/lib/security/invoice-price'
import { resolvePayoutCryptoAmount } from '@/lib/security/payout-price'
import { closeOpenPayoutProposals } from '@/lib/payout/cancel-proposals'
import { outboundBlockMessage, screenStoreAddress } from '@/lib/risk/address-screen'

const ALLOWED_TRANSITIONS: Record<string, ReadonlySet<string>> = {
  [PAYOUT_STATUS.AwaitingApproval]: new Set([
    PAYOUT_STATUS.AwaitingPayment,
    PAYOUT_STATUS.Cancelled,
  ]),
  [PAYOUT_STATUS.AwaitingPayment]: new Set([
    PAYOUT_STATUS.AwaitingApproval,
    PAYOUT_STATUS.InProgress,
    PAYOUT_STATUS.Completed,
    PAYOUT_STATUS.Cancelled,
  ]),
  [PAYOUT_STATUS.InProgress]: new Set([
    PAYOUT_STATUS.AwaitingPayment,
    PAYOUT_STATUS.Completed,
    PAYOUT_STATUS.Cancelled,
  ]),
  [PAYOUT_STATUS.Completed]: new Set(),
  [PAYOUT_STATUS.Cancelled]: new Set(),
}

function isPlausibleTxHash(txHash: string): boolean {
  if (!txHash || txHash.length < 16 || txHash.length > 128) return false
  return /^[a-zA-Z0-9:_-]+$/.test(txHash)
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.PUT) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const session = await requireAuth(req, res)
    if (!session) return

    if (!(await rateLimit(req, res, { scope: 'payout-update', limit: 60, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const payoutId = Number(req.body.id)
    if (!payoutId) {
      return res.status(200).json({ message: 'Invalid payoutId', result: false, data: null })
    }

    const owned = await prisma.payouts.findFirst({
      where: {
        payout_id: payoutId,
        status: 1,
      },
    })
    if (!owned) {
      return forbidden(res)
    }

    const access = await getStoreAccess(owned.store_id, session.userId)
    if (!access || !storeAccessHasPermission(access, STORE_PERMISSION.ManagePayouts)) {
      return forbidden(res, 'Insufficient store permission')
    }

    const nextStatus = req.body.payout_status ? String(req.body.payout_status) : ''
    const tx = req.body.tx ? String(req.body.tx) : ''
    const updateData: { [key: string]: any } = {}

    if (nextStatus) {
      const allowed = ALLOWED_TRANSITIONS[owned.payout_status] || new Set<string>()
      if (!allowed.has(nextStatus)) {
        return res.status(200).json({
          message: `Invalid status transition from ${owned.payout_status} to ${nextStatus}`,
          result: false,
          data: null,
        })
      }
      updateData.payout_status = nextStatus
    }

    let statusAfter = updateData.payout_status || owned.payout_status

    if (
      statusAfter === PAYOUT_STATUS.AwaitingPayment ||
      statusAfter === PAYOUT_STATUS.InProgress ||
      statusAfter === PAYOUT_STATUS.Completed
    ) {
      const payoutScreen = await screenStoreAddress({
        network: owned.network,
        chainId: owned.chain_id,
        address: owned.address,
      })
      const payoutBlock = outboundBlockMessage(payoutScreen)
      if (payoutBlock) {
        return res.status(200).json({ message: payoutBlock, result: false, data: null })
      }
    }

    const tokenDecimals = resolveInvoiceCryptoDecimals({
      crypto: owned.crypto,
      chainId: owned.chain_id,
      network: owned.network,
    })

    // Legacy payouts created without crypto_amount: fill at token decimals when approving / sending.
    if (
      owned.crypto_amount == null &&
      (statusAfter === PAYOUT_STATUS.AwaitingPayment ||
        statusAfter === PAYOUT_STATUS.InProgress ||
        statusAfter === PAYOUT_STATUS.Completed)
    ) {
      const storePrice = await prisma.stores.findFirst({
        where: { id: owned.store_id, status: 1 },
        select: { price_source: true },
      })
      const priced = await resolvePayoutCryptoAmount({
        crypto: owned.crypto,
        currency: owned.currency,
        amount: owned.amount,
        chainId: owned.chain_id,
        network: owned.network,
        priceSource: storePrice?.price_source,
      })
      if (priced.ok) {
        updateData.crypto_amount = Number(priced.cryptoAmount)
      }
    }

    if (
      statusAfter === PAYOUT_STATUS.InProgress ||
      statusAfter === PAYOUT_STATUS.Completed
    ) {
      const policy = await assertPayoutAllowedUnderEscrowPolicy({
        storeId: owned.store_id,
        userId: access.ownerUserId,
        sourceType: owned.source_type,
        externalPaymentId: owned.external_payment_id,
      })
      if (!policy.ok) {
        return res.status(200).json({ message: policy.message, result: false, data: null })
      }
    }

    // Completing a payout requires step-up + on-chain verification of the tx.
    if (statusAfter === PAYOUT_STATUS.Completed) {
      if (
        !(await requireAccountPassword(
          req,
          res,
          session.userId,
          req.body.account_password || req.body.password,
          'Account password required to complete payout'
        ))
      ) {
        return
      }

      const txHash = tx || String(owned.tx || '')
      if (!isPlausibleTxHash(txHash)) {
        return res.status(200).json({
          message: 'Valid transaction hash required to complete payout',
          result: false,
          data: null,
        })
      }

      const duplicate = await prisma.payouts.findFirst({
        where: {
          tx: txHash,
          status: 1,
          NOT: { payout_id: owned.payout_id },
        },
        select: { id: true },
      })
      if (duplicate) {
        return res.status(200).json({
          message: 'Transaction hash already used by another payout',
          result: false,
          data: null,
        })
      }

      let expectedAmount: number | string | null = null
      if (req.body.crypto_amount !== undefined && req.body.crypto_amount !== null && req.body.crypto_amount !== '') {
        if (!BigIsPositive(req.body.crypto_amount)) {
          return res.status(200).json({ message: 'Invalid crypto amount', result: false, data: null })
        }
        const cryptoAmountStr = RoundToTokenDecimals(req.body.crypto_amount, tokenDecimals, 'halfUp')
        expectedAmount = cryptoAmountStr
        updateData.crypto_amount = Number(cryptoAmountStr)
      } else if (updateData.crypto_amount != null) {
        expectedAmount = updateData.crypto_amount
      } else if (owned.crypto_amount != null) {
        expectedAmount = RoundToTokenDecimals(owned.crypto_amount, tokenDecimals, 'halfUp')
      }

      if (expectedAmount == null || !BigIsPositive(expectedAmount)) {
        return res.status(200).json({
          message: 'Crypto amount required to complete payout',
          result: false,
          data: null,
        })
      }

      const verified = await verifyPayoutOnChain({
        chainId: owned.chain_id,
        network: owned.network,
        txHash,
        destination: owned.address,
        crypto: owned.crypto,
        expectedAmount,
      })

      if (!verified.ok && verified.reason === 'mismatch') {
        return res.status(200).json({
          message: 'Transaction does not match payout destination, asset, or amount',
          result: false,
          data: null,
        })
      }

      if (!verified.ok && verified.reason === 'not_found') {
        // Keep hash on the payout but do not pretend Completed succeeded.
        const kept = await prisma.payouts.updateMany({
          data: {
            tx: txHash,
            payout_status: PAYOUT_STATUS.InProgress,
            ...(updateData.crypto_amount != null
              ? { crypto_amount: updateData.crypto_amount }
              : {}),
          },
          where: {
            payout_id: owned.payout_id,
            status: 1,
            payout_status: owned.payout_status,
          },
        })
        if (kept.count === 0) {
          return res.status(200).json({
            message: 'Payout status changed, retry',
            result: false,
            data: null,
          })
        }
        return res.status(200).json({
          message:
            'Transaction not confirmed on-chain yet (or could not be decoded). Status kept as In Progress — retry Mark as paid after confirmation.',
          result: false,
          data: null,
        })
      }

      updateData.tx = txHash
    }

    // Only attach a tx hash when completing or marking in-progress from a send flow.
    if (tx && statusAfter !== PAYOUT_STATUS.Completed && statusAfter !== PAYOUT_STATUS.InProgress) {
      return res.status(200).json({
        message: 'Transaction hash only allowed when completing or in progress',
        result: false,
        data: null,
      })
    }
    if (tx && statusAfter === PAYOUT_STATUS.InProgress && updateData.tx !== tx) {
      if (!isPlausibleTxHash(tx)) {
        return res.status(200).json({
          message: 'Invalid transaction hash',
          result: false,
          data: null,
        })
      }
      updateData.tx = tx
    }

    // Never let clients rewrite crypto_amount except when attaching a send tx.
    if (
      req.body.crypto_amount !== undefined &&
      req.body.crypto_amount !== null &&
      req.body.crypto_amount !== '' &&
      updateData.crypto_amount === undefined
    ) {
      if (!tx || (statusAfter !== PAYOUT_STATUS.Completed && statusAfter !== PAYOUT_STATUS.InProgress)) {
        return res.status(200).json({
          message: 'crypto_amount can only be set when completing or in progress with a transaction hash',
          result: false,
          data: null,
        })
      }
      if (!BigIsPositive(req.body.crypto_amount)) {
        return res.status(200).json({ message: 'Invalid crypto amount', result: false, data: null })
      }
      updateData.crypto_amount = Number(
        RoundToTokenDecimals(req.body.crypto_amount, tokenDecimals, 'halfUp')
      )
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(200).json({ message: 'Nothing to update', result: false, data: null })
    }

    const claimed = await prisma.payouts.updateMany({
      data: updateData,
      where: {
        payout_id: owned.payout_id,
        status: 1,
        payout_status: owned.payout_status,
      },
    })
    if (claimed.count === 0) {
      return res.status(200).json({
        message: 'Payout status changed, retry',
        result: false,
        data: null,
      })
    }
    const payout = await prisma.payouts.findFirst({
      where: { payout_id: owned.payout_id, status: 1 },
    })
    if (!payout) {
      return forbidden(res)
    }

    if (payout.payout_status === PAYOUT_STATUS.Cancelled) {
      await closeOpenPayoutProposals(prisma, [payout.payout_id])
    }

    if (
      payout.source_type === PAYOUT_SOURCE_TYPE.PullPayment &&
      payout.payout_status === PAYOUT_STATUS.Completed
    ) {
      const pull_payment = await prisma.pull_payments.findFirst({
        where: {
          pull_payment_id: payout.external_payment_id,
          user_id: access.ownerUserId,
          pull_payment_status: PULL_PAYMENT_STATUS.Active,
          status: 1,
        },
        select: {
          id: true,
          amount: true,
        },
      })

      if (pull_payment) {
        const payouts = await prisma.payouts.findMany({
          where: {
            external_payment_id: payout.external_payment_id,
            user_id: access.ownerUserId,
            payout_status: PAYOUT_STATUS.Completed,
            status: 1,
          },
          select: {
            amount: true,
          },
        })

        const settledAmount = payouts.reduce(
          (sum, item) => BigAdd(sum, String(item.amount || 0)),
          '0'
        )

        if (BigGte(settledAmount, pull_payment.amount)) {
          await prisma.pull_payments.updateMany({
            data: {
              pull_payment_status: PULL_PAYMENT_STATUS.Settled,
            },
            where: {
              pull_payment_id: payout.external_payment_id,
              user_id: access.ownerUserId,
              pull_payment_status: PULL_PAYMENT_STATUS.Active,
              status: 1,
            },
          })
        }
      }
    }

    if (updateData.payout_status && updateData.payout_status !== owned.payout_status) {
      await writeOperationLog({
        storeId: payout.store_id,
        actorUserId: session.userId,
        actorEmail: await resolveActorEmail(session.userId),
        action: AUDIT_ACTION.PAYOUT_STATUS_CHANGE,
        category: AUDIT_CATEGORY.PAYOUT,
        resourceType: 'payout',
        resourceId: String(payout.payout_id),
        summary: `Payout #${payout.payout_id}: ${owned.payout_status} → ${payout.payout_status}`,
        metadata: {
          from: owned.payout_status,
          to: payout.payout_status,
          crypto: payout.crypto,
          amount: payout.amount,
          tx: payout.tx || null,
        },
        req,
      })

      const ownerId = Number(payout.user_id)
      if (ownerId) {
        await createStoreNotification({
          userId: ownerId,
          storeId: payout.store_id,
          network: payout.network,
          settingId: NOTIFICATION_SETTING_ID.PAYOUT_UPDATES,
          label: NOTIFICATION_TYPE.Payouts,
          message: `Payout #${payout.payout_id} is now ${payout.payout_status}.`,
          url: '/payments/payouts',
        })
      }

      const payoutVars = {
        PayoutId: payout.payout_id,
        Status: payout.payout_status,
        Amount: payout.amount,
        Crypto: payout.crypto,
        CryptoAmount: payout.crypto_amount,
        Address: payout.address,
        Tx: payout.tx || '',
        StoreId: payout.store_id,
      }
      await deliverEmailRules({
        storeId: payout.store_id,
        trigger: EMAIL_RULE_TRIGGER.PAYOUT_UPDATED,
        vars: payoutVars,
      })
      if (
        payout.payout_status === PAYOUT_STATUS.AwaitingPayment &&
        owned.payout_status === PAYOUT_STATUS.AwaitingApproval
      ) {
        await deliverEmailRules({
          storeId: payout.store_id,
          trigger: EMAIL_RULE_TRIGGER.PAYOUT_APPROVED,
          vars: payoutVars,
        })
      }
    }

    if (
      payout.payout_status === PAYOUT_STATUS.Completed &&
      owned.payout_status !== PAYOUT_STATUS.Completed &&
      (payout.source_type === PAYOUT_SOURCE_TYPE.EscrowPlatform ||
        payout.source_type === PAYOUT_SOURCE_TYPE.EscrowBeneficiary ||
        payout.source_type === PAYOUT_SOURCE_TYPE.EscrowRefund)
    ) {
      const invoice = await prisma.invoices.findFirst({
        where: {
          store_id: payout.store_id,
          order_id: payout.external_payment_id,
          status: 1,
        },
      })
      if (invoice) {
        await deliverInvoiceEventWebhooks(invoice, INVOICE_WEBHOOK_EVENT.PayoutCompleted, {
          payout_id: payout.payout_id,
          payout_source_type: payout.source_type,
          payout_tx: payout.tx,
          payout_crypto_amount: payout.crypto_amount,
          payout_address: payout.address,
        })
      }
    }

    return res.status(200).json({ message: '', result: true, data: null })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
