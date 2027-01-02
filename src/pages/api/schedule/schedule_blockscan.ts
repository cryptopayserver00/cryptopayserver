import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  EMAIL_RULE_TRIGGER,
  INVOICE_SOURCE_TYPE,
  NOTIFICATION_SETTING_ID,
  NOTIFICATION_TYPE,
  ORDER_STATUS,
  PAYMENT_REQUEST_STATUS,
  PAYOUT_STATUS,
  PULL_PAYMENT_STATUS,
} from '@/packages/constants'
import { createStoreNotification } from '@/lib/notifications/notify'
import {
  deliverEmailRules,
  invoiceEmailVars,
} from '@/lib/email/deliver-rules'
import { BLOCKSCAN } from '@/packages/web3/block_scan'
import { WEB3 } from '@/packages/web3'
import {
  buildInvoiceWebhookData,
  INVOICE_WEBHOOK_EVENT,
} from '@/lib/invoice/webhook-payload'
import { applyEscrowHoldAfterSettlement } from '@/lib/escrow/hold'
import { deliverInvoiceEventWebhooks } from '@/lib/escrow/notify'
import { settleShopifyOrderForInvoice } from '@/lib/shopify/settle'
import { settleCrowdfundForInvoice } from '@/lib/plugins/settle-crowdfund'
import { ESCROW_STATUS } from '@/packages/constants'
import { EMAIL } from '@/utils/email'
import { CHAINS, COINS, LIGHTNINGNAME } from '@/packages/constants/blockchain'
import { findXrpPaymentByDestinationTag } from '@/lib/deposit/xrp-invoice'
import { LNDHUB } from '@/packages/lightning/core/lndhub'
import { LIGHTNING, lightningProbeUrl } from '@/packages/lightning'
import { prisma } from '@/lib/prisma'
import { requireCronSecret, withCronLock } from '@/lib/auth'
import { settleOrHoldInvoicePayment, isAmlHoldStatus } from '@/lib/invoice/aml-hold'
import { finalizeSettledInvoice } from '@/lib/invoice/finalize-settlement'
import {
  encryptLightningCredentials,
  unwrapLightningCredentials,
} from '@/lib/crypto/lightning'
import { assertSafeHttpUrl } from '@/lib/security/safe-url'
import { BigInvoiceAmountMatches, BigIsPositive } from '@/utils/number'
import { FindTokenByChainIdsAndSymbol } from '@/utils/web3'
import { normalizeTimestampMs } from '@/utils/invoice-format'

const BLOCKSCAN_BATCH_SIZE = 50

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!requireCronSecret(req, res)) return

    const locked = await withCronLock('schedule_blockscan', 55_000, async () => {
    console.info('Schedule Blockscan')
    if (!BLOCKSCAN.isConfigured) {
      console.warn(
        '[schedule_blockscan] BLOCKSCAN_BASE_URL unset — on-chain settlement soft-skipped this tick (Lightning invoices still checked)'
      )
    }

    const invoices = await prisma.invoices.findMany({
      where: {
        order_status: ORDER_STATUS.Processing,
        status: 1,
      },
      orderBy: { created_at: 'asc' },
      take: BLOCKSCAN_BATCH_SIZE,
    })

    const storeIds = Array.from(new Set(invoices.map((i) => i.store_id)))
    const activeStores = storeIds.length
      ? await prisma.stores.findMany({
          where: { id: { in: storeIds }, status: 1 },
          select: { id: true, invoice_paid_less_than_precent: true },
        })
      : []
    const activeStoreIds = new Set(activeStores.map((s) => s.id))
    const underpayByStore = new Map<number, number>()
    for (const s of activeStores) {
      underpayByStore.set(
        s.id,
        Math.max(0, Math.min(100, Number(s.invoice_paid_less_than_precent || 0)))
      )
    }

    const paymentSettings = storeIds.length
      ? await prisma.payment_settings.findMany({
          where: { store_id: { in: storeIds }, status: 1 },
          select: { store_id: true, chain_id: true, network: true, confirm_block: true },
        })
      : []
    const confirmByKey = new Map<string, number>()
    for (const ps of paymentSettings) {
      confirmByKey.set(
        `${ps.store_id}:${ps.chain_id}:${ps.network}`,
        Math.max(0, Number(ps.confirm_block || 0))
      )
    }

    const lnStoreIds = Array.from(
      new Set(
        invoices
          .filter(
            (i) =>
              i.chain_id === CHAINS.BITCOIN &&
              i.lightning_invoice &&
              String(i.lightning_invoice).length > 0
          )
          .map((i) => i.store_id)
      )
    )
    const lightningNetworks = lnStoreIds.length
      ? await prisma.wallet_lightning_networks.findMany({
          where: { store_id: { in: lnStoreIds }, status: 1 },
        })
      : []
    const lnByStore = new Map<number, typeof lightningNetworks>()
    for (const ln of lightningNetworks) {
      const list = lnByStore.get(ln.store_id) || []
      list.push(ln)
      lnByStore.set(ln.store_id, list)
    }

    for (const item of invoices) {
      if (isAmlHoldStatus(item.aml_status)) {
        continue
      }
      if (!activeStoreIds.has(item.store_id)) {
        continue
      }

      const requiredConfirmations =
        confirmByKey.get(`${item.store_id}:${item.chain_id}:${item.network}`) ?? 0

      let lightningInvoiceStatus = false
      let generalInvoiceStatus = false,
        hash = '',
        fromAddress = '',
        toAddress = '',
        blockTimestamp = 0
      const hasLightning =
        item.chain_id === CHAINS.BITCOIN &&
        Boolean(item.lightning_invoice && item.lightning_invoice !== '')

      if (hasLightning) {
        const lightningInvoice = String(item.lightning_invoice || '')
        const find_lightning_networks = (lnByStore.get(item.store_id) || []).filter(
          (n) =>
            Number(n.user_id) === Number(item.user_id) &&
            Number(n.network) === Number(item.network) &&
            Number(n.enabled) === 1
        )

        if (find_lightning_networks && find_lightning_networks.length > 0) {
          for (const lightItem of find_lightning_networks) {
            const safeServer = await assertSafeHttpUrl(
              lightningProbeUrl(lightItem.kind, lightItem.server),
              { allowHttp: true }
            )
            if (!safeServer.ok) {
              continue
            }

            const lnCreds = unwrapLightningCredentials(lightItem)
            if (Object.keys(lnCreds.upgrades).length > 0) {
              await prisma.wallet_lightning_networks.update({
                where: { id: lightItem.id },
                data: lnCreds.upgrades,
              })
            }

            const externalId = item.lightning_url ? String(item.lightning_url) : undefined

            switch (lightItem.kind) {
              case LIGHTNINGNAME.BLINK:
                lightningInvoiceStatus = await LIGHTNING.getInvoiceStatus(
                  LIGHTNINGNAME.BLINK,
                  lightItem.server,
                  lightningInvoice,
                  lnCreds.accessToken
                )
                break
              case LIGHTNINGNAME.CLIGHTNING:
                lightningInvoiceStatus = await LIGHTNING.getInvoiceStatus(
                  LIGHTNINGNAME.CLIGHTNING,
                  lightItem.server,
                  lightningInvoice,
                  '',
                  '',
                  '',
                  lnCreds.rune
                )
                break
              case LIGHTNINGNAME.LNBITS:
                lightningInvoiceStatus = await LIGHTNING.getInvoiceStatus(
                  LIGHTNINGNAME.LNBITS,
                  lightItem.server,
                  lightningInvoice,
                  lnCreds.accessToken
                )
                break
              case LIGHTNINGNAME.LND:
                lightningInvoiceStatus = await LIGHTNING.getInvoiceStatus(
                  LIGHTNINGNAME.LND,
                  lightItem.server,
                  lightningInvoice,
                  '',
                  lnCreds.macaroon,
                  lnCreds.certthumbprint
                )
                break
              case LIGHTNINGNAME.LNDHUB: {
                let access_token = lnCreds.accessToken

                if (
                  new Date().getTime() >
                  LNDHUB.accessTokenMaxAge + lightItem.updated_at.getTime()
                ) {
                  const [isAuthorized, data] = await LIGHTNING.testConnection(
                    LIGHTNINGNAME.LNDHUB,
                    lightItem.server
                  )
                  if (!isAuthorized) {
                    break
                  }
                  const sealedTokens = encryptLightningCredentials({
                    access_token: data.accessToken,
                    refresh_token: data.refreshToken,
                  })
                  await prisma.wallet_lightning_networks.update({
                    data: {
                      access_token: sealedTokens.access_token,
                      refresh_token: sealedTokens.refresh_token,
                    },
                    where: {
                      id: lightItem.id,
                      status: 1,
                    },
                  })

                  access_token = String(data.accessToken || '')
                }

                lightningInvoiceStatus = await LIGHTNING.getInvoiceStatus(
                  LIGHTNINGNAME.LNDHUB,
                  lightItem.server,
                  lightningInvoice,
                  access_token
                )
                break
              }
              case LIGHTNINGNAME.OPENNODE:
                lightningInvoiceStatus = await LIGHTNING.getInvoiceStatus(
                  LIGHTNINGNAME.OPENNODE,
                  lightItem.server,
                  lightningInvoice,
                  lnCreds.accessToken,
                  '',
                  '',
                  '',
                  externalId
                )
                break
              default:
                break
            }

            if (lightningInvoiceStatus) {
              break
            }
          }
        }
      }

      if (item.chain_id === CHAINS.XRP && item.destination_tag) {
        const matched = await findXrpPaymentByDestinationTag({
          network: item.network,
          address: item.destination_address,
          destinationTag: item.destination_tag,
          cryptoAmount: Number(item.crypto_amount || 0),
          createdAt: item.created_at,
        })
        if (matched?.hash) {
          hash = matched.hash
          fromAddress = matched.fromAddress
          toAddress = item.destination_address
          blockTimestamp = matched.timestamp
          generalInvoiceStatus = true
        }
      }

      if (!generalInvoiceStatus && !hasLightning && !BLOCKSCAN.isConfigured) {
        continue
      }

      const skipSharedAddressMatch = item.chain_id === CHAINS.XRP && Boolean(item.destination_tag)
      const txs =
        !generalInvoiceStatus && !skipSharedAddressMatch && BLOCKSCAN.isConfigured
          ? await BLOCKSCAN.getTransactionsByChainAndAddress(
              WEB3.getChainIds(item.network === 1, item.chain_id).toString(),
              item.destination_address
            )
          : null

      if (!generalInvoiceStatus && !txs && !hasLightning) {
        continue
      }

      if (txs?.transactions && txs.transactions.length > 0) {
        for (const txItem of txs.transactions) {
          if (
            String(txItem.address).toLowerCase() ===
              String(item.destination_address).toLowerCase() &&
            String(txItem.transact_type).toLowerCase() === 'receive' &&
            String(txItem.token).toLowerCase() === String(item.crypto).toLowerCase() &&
            // Match at token decimals; honor store underpayment tolerance.
            (() => {
              if (item.crypto_amount == null || !BigIsPositive(item.crypto_amount)) return false
              const chainIds = WEB3.getChainIds(item.network === 1, item.chain_id)
              const tokenMeta = FindTokenByChainIdsAndSymbol(
                chainIds,
                item.crypto as COINS
              )
              const decimals = Number(tokenMeta?.decimals)
              const d = Number.isFinite(decimals) && decimals >= 0 ? decimals : 8
              return BigInvoiceAmountMatches(
                txItem.amount,
                item.crypto_amount,
                d,
                underpayByStore.get(item.store_id) ?? 0
              )
            })() &&
            (() => {
              const txMs = normalizeTimestampMs(txItem.block_timestamp)
              // 2-minute skew for clock / indexing lag vs invoice creation.
              return txMs != null && txMs > item.created_at.getTime() - 2 * 60 * 1000
            })() &&
            (() => {
              if (requiredConfirmations <= 0) return true
              const confRaw = txItem.confirmations ?? txItem.confirmation
              // Fail closed when merchant requires confirmations but explorer omits them.
              if (confRaw === undefined || confRaw === null || confRaw === '') return false
              return Number(confRaw) >= requiredConfirmations
            })()
          ) {
            const claimHashRaw = String(txItem.hash || '').trim()
            if (!claimHashRaw) continue
            const claimHash =
              claimHashRaw.startsWith('0x') || claimHashRaw.startsWith('0X')
                ? claimHashRaw.toLowerCase()
                : claimHashRaw
            const sameInvoice = await prisma.invoices.findFirst({
              where: {
                hash: claimHash,
                status: 1,
              },
              select: { id: true },
            })
            if (sameInvoice) {
              continue
            }
            hash = claimHash
            fromAddress = txItem.from_address
            toAddress = txItem.to_address
            // Normalize sec/ms so Prisma BigInt + UI Date() stay consistent.
            blockTimestamp = normalizeTimestampMs(txItem.block_timestamp) ?? 0
            generalInvoiceStatus = true

            break
          }
        }
      }

      if (lightningInvoiceStatus || generalInvoiceStatus) {
        let invoice = undefined

        if (lightningInvoiceStatus) {
          const settled = await prisma.invoices.updateMany({
            data: {
              order_status: ORDER_STATUS.Settled,
              block_timestamp: new Date().getTime(),
              paid: 1,
            },
            where: {
              id: item.id,
              order_status: ORDER_STATUS.Processing,
              status: 1,
            },
          })
          if (settled.count === 0) {
            continue
          }
          invoice = await prisma.invoices.findFirst({ where: { id: item.id, status: 1 } })
          if (!invoice) continue
          await prisma.invoice_events.createMany({
            data: [
              {
                invoice_id: item.id,
                order_id: item.order_id,
                message: `Monitor the lightning invoice: ${invoice.lightning_invoice}`,
                status: 1,
              },
            ],
          })
        }

        if (generalInvoiceStatus) {
          const outcome = await settleOrHoldInvoicePayment({
            invoiceId: item.id,
            storeNetwork: item.network,
            storeChainId: item.chain_id,
            hash: String(hash || ''),
            fromAddress,
            toAddress,
            blockTimestamp,
          })
          if (outcome.held) {
            const ownerId = Number(item.user_id)
            await prisma.invoice_events.createMany({
              data: [
                {
                  invoice_id: item.id,
                  order_id: item.order_id,
                  message: `Payment held for AML review (${outcome.amlStatus}): ${outcome.reason || hash}`,
                  status: 1,
                },
              ],
            })
            if (ownerId) {
              await createStoreNotification({
                userId: ownerId,
                storeId: item.store_id,
                network: item.network,
                settingId: NOTIFICATION_SETTING_ID.INVOICE_SETTLED,
                label: NOTIFICATION_TYPE.Invoice,
                message: `Invoice #${item.order_id} payment is waiting for AML review.`,
                url: `/payments/invoices/${item.order_id}`,
              })
            }
            continue
          }
          if (!outcome.settled) {
            continue
          }
          invoice = await prisma.invoices.findFirst({ where: { id: item.id, status: 1 } })
          if (!invoice) continue
          await prisma.invoice_events.createMany({
            data: [
              {
                invoice_id: item.id,
                order_id: item.order_id,
                message: `Monitor the transaction hash: ${hash}`,
                status: 1,
              },
            ],
          })
        }

        if (!invoice) {
          continue
        }

        await finalizeSettledInvoice(invoice)
      } else {
        continue
      }
    }

    return { scanned: invoices.length, blockscanConfigured: BLOCKSCAN.isConfigured }
    })

    if (!locked.acquired) {
      return res.status(200).json({ message: 'skipped: lock held', result: true, data: null })
    }

    return res.status(200).json({ message: '', result: true, data: locked.result })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
