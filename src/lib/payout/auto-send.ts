import { prisma } from '@/lib/prisma'
import { WEB3 } from '@/packages/web3'
import { FindTokenByChainIdsAndSymbol } from '@/utils/web3'
import { COINS } from '@/packages/constants/blockchain'
import {
  AUDIT_ACTION,
  AUDIT_CATEGORY,
  AUDIT_OUTCOME,
  EMAIL_RULE_TRIGGER,
  NOTIFICATION_SETTING_ID,
  NOTIFICATION_TYPE,
  PAYOUT_MODE,
  PAYOUT_SOURCE_TYPE,
  PAYOUT_STATUS,
} from '@/packages/constants'
import { normalizePayoutMode } from '@/lib/payout/executor'
import { loadStorePaymentWallet } from '@/lib/payout/store-payment-wallet'
import { verifyPayoutOnChain } from '@/lib/payout/verify-on-chain'
import { assertPayoutAllowedUnderEscrowPolicy } from '@/lib/escrow/policy'
import { deliverInvoiceEventWebhooks } from '@/lib/escrow/notify'
import { INVOICE_WEBHOOK_EVENT } from '@/lib/invoice/webhook-payload'
import { createStoreNotification } from '@/lib/notifications/notify'
import { deliverEmailRules } from '@/lib/email/deliver-rules'
import { BigIsPositive } from '@/utils/number'
import { writeOperationLog } from '@/lib/audit/write-operation-log'
import { outboundBlockMessage, screenStoreAddress } from '@/lib/risk/address-screen'

export type AutoSendResultItem = {
  payoutId: string
  storeId: number
  ok: boolean
  status?: string
  txHash?: string | null
  message?: string
}

function isEscrowSource(sourceType: string): boolean {
  return (
    sourceType === PAYOUT_SOURCE_TYPE.EscrowPlatform ||
    sourceType === PAYOUT_SOURCE_TYPE.EscrowBeneficiary ||
    sourceType === PAYOUT_SOURCE_TYPE.EscrowRefund
  )
}

/**
 * Broadcast one EOA payout from the store payment hot wallet.
 * Caller must already enforce payout_mode=eoa and auto_send=1.
 */
export async function executeEoaPayoutAutoSend(params: {
  payoutDbId: number
}): Promise<AutoSendResultItem> {
  const payout = await prisma.payouts.findFirst({
    where: { id: params.payoutDbId, status: 1 },
  })
  if (!payout) {
    return { payoutId: '0', storeId: 0, ok: false, message: 'Payout not found' }
  }

  const payoutIdStr = String(payout.payout_id)
  if (payout.payout_status !== PAYOUT_STATUS.AwaitingPayment) {
    return {
      payoutId: payoutIdStr,
      storeId: payout.store_id,
      ok: false,
      message: `Skip status=${payout.payout_status}`,
    }
  }
  if (payout.tx) {
    return {
      payoutId: payoutIdStr,
      storeId: payout.store_id,
      ok: false,
      message: 'Payout already has a tx',
    }
  }

  const autoSendScreen = await screenStoreAddress({
    network: payout.network,
    chainId: payout.chain_id,
    address: payout.address,
  })
  const autoSendBlock = outboundBlockMessage(autoSendScreen)
  if (autoSendBlock) {
    return {
      payoutId: payoutIdStr,
      storeId: payout.store_id,
      ok: false,
      message: autoSendBlock,
    }
  }

  const policy = await assertPayoutAllowedUnderEscrowPolicy({
    storeId: payout.store_id,
    userId: payout.user_id,
    sourceType: payout.source_type,
    externalPaymentId: payout.external_payment_id,
  })
  if (!policy.ok) {
    return {
      payoutId: payoutIdStr,
      storeId: payout.store_id,
      ok: false,
      message: policy.message,
    }
  }

  if (payout.crypto_amount == null || !BigIsPositive(payout.crypto_amount)) {
    return {
      payoutId: payoutIdStr,
      storeId: payout.store_id,
      ok: false,
      message: 'crypto_amount required for auto-send (skip market-rate derivation in cron)',
    }
  }

  const wallet = await loadStorePaymentWallet({
    userId: payout.user_id,
    storeId: payout.store_id,
    chainId: payout.chain_id,
    network: payout.network,
  })
  if (!wallet.ok) {
    return {
      payoutId: payoutIdStr,
      storeId: payout.store_id,
      ok: false,
      message: wallet.message,
    }
  }

  const token = FindTokenByChainIdsAndSymbol(
    WEB3.getChainIds(payout.network === 1, payout.chain_id),
    payout.crypto as COINS
  )
  if (!token) {
    return {
      payoutId: payoutIdStr,
      storeId: payout.store_id,
      ok: false,
      message: `Unsupported crypto ${payout.crypto}`,
    }
  }

  // CAS claim: only one worker may move AwaitingPayment → InProgress without tx.
  const claimed = await prisma.payouts.updateMany({
    where: {
      id: payout.id,
      status: 1,
      payout_status: PAYOUT_STATUS.AwaitingPayment,
      OR: [{ tx: null }, { tx: '' }],
    },
    data: {
      payout_status: PAYOUT_STATUS.InProgress,
    },
  })
  if (claimed.count === 0) {
    return {
      payoutId: payoutIdStr,
      storeId: payout.store_id,
      ok: false,
      message: 'Could not claim payout (already in progress or sent)',
    }
  }

  const claimedPayout = await prisma.payouts.findFirst({
    where: { id: payout.id, status: 1 },
    select: { payout_status: true },
  })
  if (claimedPayout?.payout_status !== PAYOUT_STATUS.InProgress) {
    return {
      payoutId: payoutIdStr,
      storeId: payout.store_id,
      ok: false,
      message: `Skip status=${claimedPayout?.payout_status || 'missing'}`,
    }
  }

  let txHash = ''
  try {
    txHash = await WEB3.sendTransaction(payout.network === 1, {
      coin: token,
      value: String(payout.crypto_amount),
      privateKey: wallet.wallet.privateKey,
      mnemonic: wallet.wallet.mnemonic,
      from: wallet.wallet.address,
      to: payout.address,
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'sendTransaction failed'
    await prisma.payouts.updateMany({
      where: {
        id: payout.id,
        status: 1,
        payout_status: PAYOUT_STATUS.InProgress,
      },
      data: { payout_status: PAYOUT_STATUS.AwaitingPayment },
    })
    return {
      payoutId: payoutIdStr,
      storeId: payout.store_id,
      ok: false,
      message,
    }
  }

  if (!txHash) {
    await prisma.payouts.updateMany({
      where: {
        id: payout.id,
        status: 1,
        payout_status: PAYOUT_STATUS.InProgress,
      },
      data: { payout_status: PAYOUT_STATUS.AwaitingPayment },
    })
    return {
      payoutId: payoutIdStr,
      storeId: payout.store_id,
      ok: false,
      message: 'sendTransaction returned empty hash',
    }
  }

  // Attach tx while In Progress; attempt Completed if on-chain verify succeeds.
  await prisma.payouts.updateMany({
    where: {
      id: payout.id,
      status: 1,
      payout_status: PAYOUT_STATUS.InProgress,
    },
    data: {
      tx: txHash,
      payout_status: PAYOUT_STATUS.InProgress,
    },
  })

  const verified = await verifyPayoutOnChain({
    chainId: payout.chain_id,
    network: payout.network,
    txHash,
    destination: payout.address,
    crypto: payout.crypto,
    expectedAmount: payout.crypto_amount,
  })

  let finalStatus = PAYOUT_STATUS.InProgress
  if (verified.ok) {
    const completed = await prisma.payouts.updateMany({
      where: {
        id: payout.id,
        status: 1,
        payout_status: PAYOUT_STATUS.InProgress,
      },
      data: { payout_status: PAYOUT_STATUS.Completed },
    })
    if (completed.count > 0) {
      finalStatus = PAYOUT_STATUS.Completed
    }

    if (completed.count > 0 && isEscrowSource(payout.source_type)) {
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
          payout_tx: txHash,
          payout_crypto_amount: payout.crypto_amount,
          payout_address: payout.address,
        })
      }
    }
  }

  try {
    await createStoreNotification({
      userId: payout.user_id,
      storeId: payout.store_id,
      network: payout.network,
      settingId: NOTIFICATION_SETTING_ID.PAYOUT_UPDATES,
      label: NOTIFICATION_TYPE.Payouts,
      message: `Auto-send payout #${payoutIdStr}: ${finalStatus} tx=${txHash}`,
    })
  } catch (e) {
    console.error('auto-send notification failed', e)
  }

  try {
    await deliverEmailRules({
      storeId: payout.store_id,
      trigger: EMAIL_RULE_TRIGGER.PAYOUT_UPDATED,
      vars: {
        PayoutId: payoutIdStr,
        Status: finalStatus,
        Amount: payout.amount,
        Crypto: payout.crypto,
        CryptoAmount: payout.crypto_amount,
        Address: payout.address,
        Tx: txHash,
        StoreId: payout.store_id,
      },
    })
  } catch (e) {
    console.error('auto-send email failed', e)
  }

  return {
    payoutId: payoutIdStr,
    storeId: payout.store_id,
    ok: true,
    status: finalStatus,
    txHash,
  }
}

/**
 * Cron batch: payout_settings with auto_send=1 and EOA mode.
 * threshold: fiat amount floor (0 = all). Requires crypto_amount on each payout.
 */
export async function runAutoPayoutSends(params?: {
  limit?: number
}): Promise<{
  scannedSettings: number
  attempted: number
  completed: number
  inProgress: number
  failed: number
  skipped: number
  results: AutoSendResultItem[]
}> {
  const limit = Math.max(1, Math.min(params?.limit ?? 10, 25))
  const settings = await prisma.payout_settings.findMany({
    where: { status: 1, auto_send: 1 },
  })

  const results: AutoSendResultItem[] = []
  let attempted = 0
  let completed = 0
  let inProgress = 0
  let failed = 0
  let skipped = 0

  for (const setting of settings) {
    if (attempted >= limit) break
    if (normalizePayoutMode(setting.payout_mode) !== PAYOUT_MODE.Eoa) {
      skipped += 1
      continue
    }

    const threshold = Number(setting.threshold || 0)
    const payouts = await prisma.payouts.findMany({
      where: {
        store_id: setting.store_id,
        user_id: setting.user_id,
        chain_id: setting.chain_id,
        network: setting.network,
        payout_status: PAYOUT_STATUS.AwaitingPayment,
        status: 1,
        OR: [{ tx: null }, { tx: '' }],
      },
      orderBy: { id: 'asc' },
      take: 50,
    })

    for (const payout of payouts) {
      if (attempted >= limit) break
      if (threshold > 0 && !(Number(payout.amount) >= threshold)) {
        skipped += 1
        continue
      }

      attempted += 1
      const outcome = await executeEoaPayoutAutoSend({ payoutDbId: payout.id })
      results.push(outcome)
      if (!outcome.ok) {
        failed += 1
      } else if (outcome.status === PAYOUT_STATUS.Completed) {
        completed += 1
      } else {
        inProgress += 1
      }

      if (outcome.storeId) {
        await writeOperationLog({
          storeId: outcome.storeId,
          actorUserId: null,
          actorEmail: 'system:auto-send',
          action: AUDIT_ACTION.PAYOUT_AUTO_SEND_RUN,
          category: AUDIT_CATEGORY.PAYOUT,
          resourceType: 'payout',
          resourceId: outcome.payoutId,
          outcome: outcome.ok ? AUDIT_OUTCOME.SUCCESS : AUDIT_OUTCOME.FAILURE,
          summary: outcome.ok
            ? `Auto-send payout #${outcome.payoutId} → ${outcome.status || 'ok'}`
            : `Auto-send payout #${outcome.payoutId} failed`,
          metadata: {
            ok: outcome.ok,
            status: outcome.status || null,
            txHash: outcome.txHash || null,
            message: outcome.message || null,
          },
        })
      }
    }
  }

  return {
    scannedSettings: settings.length,
    attempted,
    completed,
    inProgress,
    failed,
    skipped,
    results,
  }
}
