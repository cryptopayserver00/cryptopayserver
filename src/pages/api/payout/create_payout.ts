import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { BigIsPositive } from '@/utils/number'
import {
  EMAIL_RULE_TRIGGER,
  NOTIFICATION_SETTING_ID,
  NOTIFICATION_TYPE,
  PAYOUT_SOURCE_TYPE,
  PAYOUT_STATUS,
} from '@/packages/constants'
import { createStoreNotification } from '@/lib/notifications/notify'
import { deliverEmailRules } from '@/lib/email/deliver-rules'
import { prisma } from '@/lib/prisma'
import { rateLimit } from '@/lib/auth'
import { readAccessToken, verifyPublicResource } from '@/lib/security/public-token'
import { WEB3 } from '@/packages/web3'
import { CHAINS } from '@/packages/constants/blockchain'
import { resolvePayoutCryptoAmount } from '@/lib/security/payout-price'
import { formatInvoiceFiatAmount } from '@/utils/invoice-format'
import { createPullPaymentClaim } from '@/lib/payout/claim-pull-payment'
import { payoutScreeningGate, screenStoreAddress } from '@/lib/risk/address-screen'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!(await rateLimit(req, res, { scope: 'ext-payout', limit: 30, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const network = Number(req.body.network)
    if (!network) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    const chainId = Number(req.body.chain_id)
    if (!chainId) {
      return res.status(200).json({ message: 'Invalid chainId', result: false, data: null })
    }

    if (req.body.amount == null || req.body.amount === '' || !BigIsPositive(req.body.amount)) {
      return res.status(200).json({ message: 'Invalid amount', result: false, data: null })
    }
    // Fiat claim amount — 2 dp for standard currencies.
    const amountStr = formatInvoiceFiatAmount(req.body.amount, 2)
    const amount = Number(amountStr)
    if (!BigIsPositive(amount)) {
      return res.status(200).json({ message: 'Invalid amount', result: false, data: null })
    }

    const externalPaymentId = Number(req.body.external_payment_id)
    if (!externalPaymentId) {
      return res
        .status(200)
        .json({ message: 'Invalid externalPaymentId', result: false, data: null })
    }

    if (!verifyPublicResource('pull_payment', externalPaymentId, readAccessToken(req))) {
      return res
        .status(403)
        .json({ message: 'Invalid or missing access token', result: false, data: null })
    }

    const address = String(req.body.address || '').trim()
    if (!address) {
      return res.status(200).json({ message: 'Invalid address', result: false, data: null })
    }

    const sourceType = req.body.source_type
    const currency = String(req.body.currency || '')
    const crypto = String(req.body.crypto || '')

    if (sourceType !== PAYOUT_SOURCE_TYPE.PullPayment) {
      return res.status(200).json({ message: 'Invalid source type', result: false, data: null })
    }

    if (!currency || !crypto) {
      return res.status(200).json({ message: 'Invalid currency or crypto', result: false, data: null })
    }

    const addressOk = await WEB3.checkAddress(network === 1, chainId as CHAINS, address)
    if (!addressOk) {
      return res.status(200).json({ message: 'Invalid chain address', result: false, data: null })
    }

    const screening = payoutScreeningGate(
      await screenStoreAddress({ network, chainId, address })
    )
    if (screening.reject) {
      return res.status(200).json({ message: screening.reject, result: false, data: null })
    }

    const pullPreview = await prisma.pull_payments.findFirst({
      where: { pull_payment_id: externalPaymentId, status: 1 },
      select: { store_id: true },
    })
    const storePrice = pullPreview
      ? await prisma.stores.findFirst({
          where: { id: pullPreview.store_id, status: 1 },
          select: { price_source: true },
        })
      : null

    // Lock crypto_amount at create time (token decimals) — Send page must not re-derive from float/rate noise.
    const priced = await resolvePayoutCryptoAmount({
      crypto,
      currency,
      amount: amountStr,
      chainId,
      network,
      priceSource: storePrice?.price_source,
    })
    if (!priced.ok) {
      return res.status(200).json({ message: priced.message, result: false, data: null })
    }
    const cryptoAmount = Number(priced.cryptoAmount)
    if (!BigIsPositive(cryptoAmount)) {
      return res.status(200).json({ message: 'Invalid crypto amount', result: false, data: null })
    }

    const claimed = await createPullPaymentClaim({
      externalPaymentId,
      network,
      chainId,
      address,
      currency,
      crypto,
      amount,
      amountStr,
      cryptoAmount,
    })
    if (!claimed.ok) {
      return res.status(200).json({ message: claimed.error, result: false, data: null })
    }

    const payout = claimed.payout
    const ownerId = Number(payout.user_id)
    if (ownerId) {
      if (payout.payout_status === PAYOUT_STATUS.AwaitingApproval) {
        await createStoreNotification({
          userId: ownerId,
          storeId: payout.store_id,
          network: payout.network,
          settingId: NOTIFICATION_SETTING_ID.PAYOUT_APPROVAL,
          label: NOTIFICATION_TYPE.Payouts,
          message: `Payout #${payout.payout_id} needs your approval.`,
          url: '/payments/payouts',
        })
      } else {
        await createStoreNotification({
          userId: ownerId,
          storeId: payout.store_id,
          network: payout.network,
          settingId: NOTIFICATION_SETTING_ID.PAYOUT_UPDATES,
          label: NOTIFICATION_TYPE.Payouts,
          message: `New payout #${payout.payout_id} is ${payout.payout_status}.`,
          url: '/payments/payouts',
        })
      }
    }

    const payoutVars = {
      PayoutId: payout.payout_id,
      Status: payout.payout_status,
      Amount: payout.amount,
      Crypto: payout.crypto,
      CryptoAmount: payout.crypto_amount,
      Address: payout.address,
      StoreId: payout.store_id,
    }
    await deliverEmailRules({
      storeId: payout.store_id,
      trigger: EMAIL_RULE_TRIGGER.PAYOUT_CREATED,
      vars: payoutVars,
    })
    if (payout.payout_status === PAYOUT_STATUS.AwaitingPayment) {
      await deliverEmailRules({
        storeId: payout.store_id,
        trigger: EMAIL_RULE_TRIGGER.PAYOUT_APPROVED,
        vars: payoutVars,
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: payout.id,
        cryptoAmount: priced.cryptoAmount,
        decimals: priced.decimals,
        rate: priced.rate,
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
