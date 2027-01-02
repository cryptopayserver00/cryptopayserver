import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  BigIsPositive,
  BtcToMsatoshis,
  GenerateOrderIDByTime,
} from '@/utils/number'
import { formatInvoiceFiatAmount } from '@/utils/invoice-format'
import {
  EMAIL_RULE_TRIGGER,
  ESCROW_STATUS,
  INVOICE_SOURCE_TYPE,
  NOTIFICATION_SETTING_ID,
  NOTIFICATION_TYPE,
  ORDER_STATUS,
} from '@/packages/constants'
import { createStoreNotification } from '@/lib/notifications/notify'
import {
  deliverEmailRules,
  invoiceEmailVars,
} from '@/lib/email/deliver-rules'
import { CHAINS, LIGHTNINGNAME } from '@/packages/constants/blockchain'
import { LIGHTNING, lightningProbeUrl } from '@/packages/lightning'
import { LNDHUB } from '@/packages/lightning/core/lndhub'
import { prisma } from '@/lib/prisma'
import {
  apiKeyHasPermission,
  getStoreAccess,
  rateLimit,
  requireAuthOrApiKey,
  STORE_PERMISSION,
  storeAccessHasPermission,
  forbidden,
} from '@/lib/auth'
import {
  encryptLightningCredentials,
  unwrapLightningCredentials,
} from '@/lib/crypto/lightning'
import { resolveAndValidateInvoicePrice } from '@/lib/security/invoice-price'
import { signPublicResource } from '@/lib/security/public-token'
import { assertSafeHttpUrl } from '@/lib/security/safe-url'
import { checkChainSweepEnabled } from '@/packages/web3/sweep_status'
import { getOrCreateEscrowSettings } from '@/lib/escrow/settings'
import { assertBeneficiaryAllowed } from '@/lib/escrow/allowlist'
import { assertDepositSaltAvailable } from '@/lib/escrow/salt'
import { resolveInvoiceDepositAddress } from '@/lib/create2/resolve-deposit'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!(await rateLimit(req, res, { scope: 'create-invoice', limit: 60, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const currency = req.body.currency
    const crypto = req.body.crypto
    const description = req.body.description
    const buyerEmail = req.body.buyer_email
    const metadata = req.body.metadata
    let notificationUrl = req.body.notification_url ? String(req.body.notification_url) : ''
    const notificationEmail = req.body.notification_email
    const showBtcLn = req.body.show_btc_ln
    const showBtcUrl = req.body.show_btc_url

    const owned = await requireAuthOrApiKey(req, res, req.body.store_id, req.body.user_id)
    if (!owned) return
    const { userId, storeId } = owned

    // APIKEYPERMISSIONS id 2 = Create an invoice
    if (owned.via === 'api_key' && !apiKeyHasPermission(owned.permissions, 2)) {
      return res.status(403).json({
        message: 'API key lacks create-invoice permission',
        result: false,
        data: null,
      })
    }

    if (owned.via === 'session' && owned.actorUserId) {
      const access = await getStoreAccess(owned.storeId, owned.actorUserId)
      if (!access || !storeAccessHasPermission(access, STORE_PERMISSION.ModifyInvoices)) {
        return forbidden(res, 'Insufficient store permission')
      }
    }


    const chainId = Number(req.body.chain_id)
    if (!chainId) {
      return res.status(200).json({ message: 'Invalid chainId', result: false, data: null })
    }

    const network = Number(req.body.network)
    if (!network) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    const sweep = await checkChainSweepEnabled(chainId, network)
    if (!sweep.ok) {
      return res.status(200).json({
        message: sweep.message || 'Blockchain payment monitoring is not enabled',
        result: false,
        data: null,
      })
    }

    if (req.body.amount == null || req.body.amount === '' || !BigIsPositive(req.body.amount)) {
      return res.status(200).json({ message: 'Invalid amount', result: false, data: null })
    }
    if (
      req.body.crypto_amount == null ||
      req.body.crypto_amount === '' ||
      !BigIsPositive(req.body.crypto_amount)
    ) {
      return res.status(200).json({ message: 'Invalid crypto amount', result: false, data: null })
    }
    if (req.body.rate == null || req.body.rate === '' || !BigIsPositive(req.body.rate)) {
      return res.status(200).json({ message: 'Invalid rate', result: false, data: null })
    }

    if (!currency) {
      return res.status(200).json({ message: 'Invalid currency', result: false, data: null })
    }

    if (!crypto) {
      return res.status(200).json({ message: 'Invalid crypto', result: false, data: null })
    }

    const storeRow = await prisma.stores.findFirst({
      where: { id: storeId, status: 1 },
      select: { price_source: true },
    })
    if (!storeRow) {
      return res.status(200).json({ message: 'Store unavailable', result: false, data: null })
    }

    const priced = await resolveAndValidateInvoicePrice({
      crypto: String(crypto),
      currency: String(currency),
      amount: req.body.amount,
      clientRate: req.body.rate,
      clientCryptoAmount: req.body.crypto_amount,
      chainId,
      network,
      priceSource: storeRow.price_source,
    })
    if (!priced.ok) {
      return res.status(200).json({ message: priced.message, result: false, data: null })
    }
    // Float DB columns: convert only after Big-validated decimal strings.
    // Fiat → 2dp; cryptoAmount already rounded UP to token on-chain decimals.
    const amount = Number(formatInvoiceFiatAmount(req.body.amount, 2))
    const rate = Number(priced.rate)
    const crypto_amount = Number(priced.cryptoAmount)

    if (notificationUrl) {
      const safeNotify = await assertSafeHttpUrl(notificationUrl)
      if (!safeNotify.ok) {
        return res.status(200).json({ message: safeNotify.message, result: false, data: null })
      }
      notificationUrl = safeNotify.url.toString()
    }

    const orderId = GenerateOrderIDByTime()

    const payment_setting = await prisma.payment_settings.findFirst({
      where: {
        user_id: userId,
        store_id: storeId,
        chain_id: chainId,
        network: network,
        status: 1,
      },
      select: {
        current_used_address_id: true,
        payment_expire: true,
      },
    })

    if (!payment_setting) {
      return res.status(200).json({
        message: 'Invalid payment setting',
        result: false,
        data: null,
      })
    }

    const address = await prisma.addresses.findFirst({
      where: {
        id: payment_setting.current_used_address_id,
        user_id: userId,
        status: 1,
      },
      select: {
        address: true,
      },
    })

    if (!address) {
      return res.status(200).json({
        message: 'Invalid address',
        result: false,
        data: null,
      })
    }

    const paid = 2 // unpaid
    const orderStatus = ORDER_STATUS.Processing // settled, invalid, expired, processing

    const now = new Date()
    const expirationDate = new Date(
      now.setMinutes(now.getMinutes() + payment_setting.payment_expire)
    )
    // const expirationDate = now.getTime() + parseInt(paymentExpire) * 60 * 1000;
    const sourceType = INVOICE_SOURCE_TYPE.Invoice

    // handle lightning network
    let lightningInvoice = '',
      lightningUrl = ''
    if (chainId === CHAINS.BITCOIN) {
      const find_lightning_network = await prisma.wallet_lightning_networks.findFirst({
        where: {
          user_id: userId,
          store_id: storeId,
          network,
          enabled: 1,
          status: 1,
        },
      })

      if (find_lightning_network) {
        if (showBtcLn === 1) {
          const safeLn = await assertSafeHttpUrl(
            lightningProbeUrl(find_lightning_network.kind, find_lightning_network.server),
            { allowHttp: true }
          )
          if (!safeLn.ok) {
            return res.status(200).json({ message: safeLn.message, result: false, data: null })
          }

          const lndDescription = `Pay invoice (Order ID: ${orderId})`
          const amountMsat = BtcToMsatoshis(priced.cryptoAmount)
          const lnCreds = unwrapLightningCredentials(find_lightning_network)
          if (Object.keys(lnCreds.upgrades).length > 0) {
            await prisma.wallet_lightning_networks.update({
              where: { id: find_lightning_network.id },
              data: lnCreds.upgrades,
            })
          }

          let lnResult: { paymentRequest: string; externalId?: string } = {
            paymentRequest: '',
          }

          switch (find_lightning_network.kind) {
            case LIGHTNINGNAME.BLINK:
              lnResult = await LIGHTNING.addInvoice(
                LIGHTNINGNAME.BLINK,
                find_lightning_network.server,
                amountMsat,
                lndDescription,
                '',
                lnCreds.accessToken,
                '',
                lnCreds.certthumbprint
              )
              break
            case LIGHTNINGNAME.CLIGHTNING:
              lnResult = await LIGHTNING.addInvoice(
                LIGHTNINGNAME.CLIGHTNING,
                find_lightning_network.server,
                amountMsat,
                lndDescription,
                '',
                '',
                '',
                '',
                lnCreds.rune
              )
              break
            case LIGHTNINGNAME.LNBITS:
              lnResult = await LIGHTNING.addInvoice(
                LIGHTNINGNAME.LNBITS,
                find_lightning_network.server,
                amountMsat,
                lndDescription,
                '',
                lnCreds.accessToken
              )
              break
            case LIGHTNINGNAME.LND:
              lnResult = await LIGHTNING.addInvoice(
                LIGHTNINGNAME.LND,
                find_lightning_network.server,
                amountMsat,
                lndDescription,
                '',
                '',
                lnCreds.macaroon,
                lnCreds.certthumbprint
              )
              break
            case LIGHTNINGNAME.LNDHUB: {
              let access_token = lnCreds.accessToken
              if (
                new Date().getTime() >
                LNDHUB.accessTokenMaxAge + find_lightning_network.updated_at.getTime()
              ) {
                const [isAuthorized, data] = await LIGHTNING.testConnection(
                  LIGHTNINGNAME.LNDHUB,
                  find_lightning_network.server
                )
                if (!isAuthorized) {
                  return res
                    .status(200)
                    .json({ message: 'Invalid authorized', result: false, data: null })
                }
                const sealedTokens = encryptLightningCredentials({
                  access_token: data.accessToken,
                  refresh_token: data.refreshToken,
                })
                const result = await prisma.wallet_lightning_networks.updateMany({
                  data: {
                    access_token: sealedTokens.access_token,
                    refresh_token: sealedTokens.refresh_token,
                  },
                  where: {
                    id: find_lightning_network.id,
                    status: 1,
                  },
                })

                if (result.count === 0) {
                  return res
                    .status(200)
                    .json({ message: 'Cannot update', result: false, data: null })
                }

                access_token = String(data.accessToken || '')
              }

              lnResult = await LIGHTNING.addInvoice(
                LIGHTNINGNAME.LNDHUB,
                find_lightning_network.server,
                amountMsat,
                lndDescription,
                '',
                access_token
              )
              break
            }
            case LIGHTNINGNAME.OPENNODE:
              lnResult = await LIGHTNING.addInvoice(
                LIGHTNINGNAME.OPENNODE,
                find_lightning_network.server,
                amountMsat,
                lndDescription,
                '',
                lnCreds.accessToken
              )
              break
            default:
              break
          }

          lightningInvoice = lnResult.paymentRequest
          lightningUrl = lnResult.externalId || ''

          if (!lightningInvoice || lightningInvoice === '') {
            return res
              .status(200)
              .json({ message: 'Invalid lightning invoice', result: false, data: null })
          }
        }

        if (showBtcUrl === 1) {
        }
      }
    }

    const escrowSettings = await getOrCreateEscrowSettings(storeId, userId)
    const bodyBeneficiary = String(req.body.beneficiary_address || '').trim()
    const allowCheck = assertBeneficiaryAllowed({
      beneficiaryAddress: bodyBeneficiary,
      requireAllowlist: Number(escrowSettings.require_beneficiary_allowlist) === 1,
      allowlist: escrowSettings.beneficiary_allowlist,
    })
    if (!allowCheck.ok) {
      return res.status(200).json({ message: allowCheck.message, result: false, data: null })
    }

    const deposit = await resolveInvoiceDepositAddress({
      userId,
      storeId,
      orderId,
      chainId,
      network,
      escrowSettings,
      fixedAddress: { address: address.address },
    })
    if (deposit.depositSalt) {
      const saltOk = await assertDepositSaltAvailable({ storeId, orderId })
      if (!saltOk.ok) {
        return res.status(200).json({ message: saltOk.message, result: false, data: null })
      }
    }

    const invoice = await prisma.invoices.create({
      data: {
        user_id: userId,
        store_id: storeId,
        chain_id: chainId,
        network: network,
        order_id: orderId,
        source_type: sourceType,
        amount: amount,
        crypto: crypto,
        crypto_amount: crypto_amount,
        currency: currency,
        rate: rate,
        lightning_invoice: lightningInvoice,
        lightning_url: lightningUrl,
        description: description,
        buyer_email: buyerEmail,
        destination_address: deposit.destinationAddress,
        destination_tag: deposit.destinationTag,
        deposit_mode: deposit.depositMode,
        deposit_salt: deposit.depositSalt,
        deposit_factory: deposit.depositFactory,
        deposit_deployed: deposit.depositDeployed,
        escrow_status: ESCROW_STATUS.None,
        beneficiary_address: bodyBeneficiary || null,
        paid: paid,
        metadata: metadata,
        notification_url: notificationUrl,
        notification_email: notificationEmail,
        order_status: orderStatus,
        expiration_at: expirationDate,
        external_payment_id: 0,
        status: 1,
      },
    })

    // create event of invoice
    const result = await prisma.invoice_events.createMany({
      data: [
        {
          invoice_id: invoice.id,
          order_id: orderId,
          message: 'Creation of invoice starting',
          status: 1,
        },
        {
          invoice_id: invoice.id,
          order_id: orderId,
          message: `${crypto}_${currency}: The rating rule is ${storeRow.price_source || 'CoinGecko'}(${crypto}_${currency})`,
          status: 1,
        },
        {
          invoice_id: invoice.id,
          order_id: orderId,
          message: `${crypto}_${currency}: The evaluated rating rule is ${rate}`,
          status: 1,
        },
        {
          invoice_id: invoice.id,
          order_id: orderId,
          message: `Invoice ${orderId} new event: invoice_created`,
          status: 1,
        },
        {
          invoice_id: invoice.id,
          order_id: orderId,
          message: deposit.fellBackToFixed
            ? `Deposit mode fallback to fixed: ${deposit.fallbackReason || 'unspecified'}`
            : `Deposit mode ${deposit.depositMode}; destination ${deposit.destinationAddress}`,
          status: 1,
        },
      ],
    })

    if (result.count === 0) {
      return res.status(200).json({
        message: 'Invalid create',
        result: false,
        data: null,
      })
    }

    await createStoreNotification({
      userId,
      storeId,
      network,
      settingId: NOTIFICATION_SETTING_ID.INVOICE_CREATED,
      label: NOTIFICATION_TYPE.Invoice,
      message: `New invoice #${orderId} is awaiting payment.`,
      url: `/payments/invoices/${orderId}`,
    })

    const emailVars = invoiceEmailVars(invoice)
    const invoiceBuyerEmail = invoice.buyer_email || invoice.notification_email
    await deliverEmailRules({
      storeId,
      trigger: EMAIL_RULE_TRIGGER.INVOICE_CREATED,
      vars: emailVars,
      buyerEmail: invoiceBuyerEmail,
    })
    await deliverEmailRules({
      storeId,
      trigger: EMAIL_RULE_TRIGGER.INVOICE_PROCESSING,
      vars: emailVars,
      buyerEmail: invoiceBuyerEmail,
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        orderId: orderId,
        accessToken: signPublicResource('invoice', orderId),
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
