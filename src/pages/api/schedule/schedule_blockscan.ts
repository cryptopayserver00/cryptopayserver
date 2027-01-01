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
import { LNDHUB } from '@/packages/lightning/core/lndhub'
import { LIGHTNING, lightningProbeUrl } from '@/packages/lightning'
import { prisma } from '@/lib/prisma'
import { requireCronSecret, withCronLock } from '@/lib/auth'
import {
  LOCKED_TX_OPTIONS,
  acquireInvoiceHashLock,
  releaseInvoiceHashLock,
} from '@/lib/db/row-lock'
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
      if (!activeStoreIds.has(item.store_id)) {
        continue
      }

      const requiredConfirmations =
        confirmByKey.get(`${item.store_id}:${item.chain_id}:${item.network}`) ?? 0

      let lightningInvoiceStatus = false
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

      if (!hasLightning && !BLOCKSCAN.isConfigured) {
        continue
      }

      const txs = BLOCKSCAN.isConfigured
        ? await BLOCKSCAN.getTransactionsByChainAndAddress(
            WEB3.getChainIds(item.network === 1, item.chain_id).toString(),
            item.destination_address
          )
        : null

      if (!txs && !hasLightning) {
        continue
      }

      let generalInvoiceStatus = false,
        hash = '',
        fromAddress = '',
        toAddress = '',
        blockTimestamp = 0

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
        let invoice_event_datas = []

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

          invoice_event_datas.push({
            invoice_id: item.id,
            order_id: item.order_id,
            message: `Monitor the lightning invoice: ${invoice.lightning_invoice}`,
            status: 1,
          })
        }

        if (generalInvoiceStatus) {
          // Lock the hash first so two invoices cannot settle the same payment.
          const settled = await prisma.$transaction(async (tx) => {
            const locked = await acquireInvoiceHashLock(tx, String(hash || ''))
            if (!locked) {
              return { count: 0 }
            }
            try {
              const sameInvoice = await tx.invoices.findFirst({
                where: {
                  hash: hash,
                  status: 1,
                },
                select: { id: true },
              })
              if (sameInvoice) {
                return { count: 0 }
              }
              return await tx.invoices.updateMany({
                data: {
                  hash: hash,
                  from_address: fromAddress,
                  to_address: toAddress,
                  order_status: ORDER_STATUS.Settled,
                  block_timestamp: blockTimestamp,
                  paid: 1,
                },
                where: {
                  id: item.id,
                  order_status: ORDER_STATUS.Processing,
                  status: 1,
                  OR: [{ hash: null }, { hash: '' }],
                },
              })
            } finally {
              await releaseInvoiceHashLock(tx, String(hash || ''))
            }
          }, LOCKED_TX_OPTIONS)
          if (settled.count === 0) {
            continue
          }
          invoice = await prisma.invoices.findFirst({ where: { id: item.id, status: 1 } })
          if (!invoice) continue

          invoice_event_datas.push({
            invoice_id: item.id,
            order_id: item.order_id,
            message: `Monitor the transaction hash: ${hash}`,
            status: 1,
          })
        }

        if (!invoice) {
          continue
        }

        switch (invoice.source_type) {
          case INVOICE_SOURCE_TYPE.Invoice:
            const notifyBody = buildInvoiceWebhookData(invoice)
            await deliverInvoiceEventWebhooks(invoice, INVOICE_WEBHOOK_EVENT.Settled)
            await settleShopifyOrderForInvoice(invoice)
            await settleCrowdfundForInvoice(invoice)

            const heldInvoice = await applyEscrowHoldAfterSettlement(invoice.id)
            if (heldInvoice?.escrow_status === ESCROW_STATUS.Held) {
              await deliverInvoiceEventWebhooks(heldInvoice, INVOICE_WEBHOOK_EVENT.EscrowHeld)
              invoice_event_datas.push({
                invoice_id: item.id,
                order_id: item.order_id,
                message: `Escrow held (${heldInvoice.deposit_mode || 'fixed'}; fee ${heldInvoice.platform_fee_bps ?? 0} bps)`,
                status: 1,
              })
              const holdOwnerId = Number(item.user_id)
              if (holdOwnerId) {
                await createStoreNotification({
                  userId: holdOwnerId,
                  storeId: item.store_id,
                  network: item.network,
                  settingId: NOTIFICATION_SETTING_ID.ESCROW_UPDATES,
                  label: NOTIFICATION_TYPE.Escrow,
                  message: `Escrow held on invoice #${item.order_id}.`,
                  url: `/payments/invoices/${item.order_id}`,
                })
              }
              await deliverEmailRules({
                storeId: item.store_id,
                trigger: EMAIL_RULE_TRIGGER.ESCROW_HELD,
                vars: invoiceEmailVars(heldInvoice),
                buyerEmail: heldInvoice.buyer_email || heldInvoice.notification_email,
              })
            }

            const settledVars = invoiceEmailVars(invoice)
            const settledBuyer = invoice.buyer_email || invoice.notification_email
            await deliverEmailRules({
              storeId: item.store_id,
              trigger: EMAIL_RULE_TRIGGER.INVOICE_SETTLED,
              vars: settledVars,
              buyerEmail: settledBuyer,
            })
            await deliverEmailRules({
              storeId: item.store_id,
              trigger: EMAIL_RULE_TRIGGER.INVOICE_PAYMENT_SETTLED,
              vars: settledVars,
              buyerEmail: settledBuyer,
            })
            await deliverEmailRules({
              storeId: item.store_id,
              trigger: EMAIL_RULE_TRIGGER.INVOICE_RECEIVED_PAYMENT,
              vars: settledVars,
              buyerEmail: settledBuyer,
            })

            if (invoice.notification_email && invoice.notification_email !== '') {
              await EMAIL.sendInvoiceEmail(invoice.notification_email, notifyBody, {
                storeId: item.store_id,
                subject: `Invoice #${item.order_id} settled`,
              })
            }
            break
          case INVOICE_SOURCE_TYPE.PaymentRequest:
            const find_payment_request = await prisma.payment_requests.findFirst({
              where: {
                payment_request_id: invoice.external_payment_id,
                payment_request_status: PAYMENT_REQUEST_STATUS.Pending,
                status: 1,
              },
              select: {
                amount: true,
              },
            })
            if (!find_payment_request) {
              continue
            }

            const find_payment_request_invoice = await prisma.invoices.findMany({
              where: {
                source_type: INVOICE_SOURCE_TYPE.PaymentRequest,
                external_payment_id: invoice.external_payment_id,
                order_status: ORDER_STATUS.Settled,
                status: 1,
              },
              select: {
                amount: true,
              },
            })

            const settledAmount = find_payment_request_invoice.reduce(
              (sum, invoice) => sum + invoice.amount,
              0
            )

            if (settledAmount >= find_payment_request.amount) {
              const update_payment_request = await prisma.payment_requests.updateMany({
                data: {
                  payment_request_status: PAYMENT_REQUEST_STATUS.Settled,
                },
                where: {
                  payment_request_id: invoice.external_payment_id,
                  payment_request_status: PAYMENT_REQUEST_STATUS.Pending,
                  status: 1,
                },
              })
              if (update_payment_request.count === 0) {
                continue
              }
            }

            break
          case INVOICE_SOURCE_TYPE.Payout: {
            const payoutRow = await prisma.payouts.findFirst({
              where: {
                payout_id: invoice.external_payment_id,
                payout_status: PAYOUT_STATUS.InProgress,
                status: 1,
              },
            })
            if (!payoutRow?.tx) {
              break
            }
            const { verifyPayoutOnChain } = await import('@/lib/payout/verify-on-chain')
            const verified = await verifyPayoutOnChain({
              chainId: payoutRow.chain_id,
              network: payoutRow.network,
              txHash: String(payoutRow.tx),
              destination: payoutRow.address,
              crypto: payoutRow.crypto,
              expectedAmount: payoutRow.crypto_amount != null ? payoutRow.crypto_amount : null,
            })
            if (!verified.ok) {
              // Stay InProgress until explorer confirms SUCCESS.
              break
            }
            await prisma.payouts.updateMany({
              data: {
                payout_status: PAYOUT_STATUS.Completed,
              },
              where: {
                payout_id: invoice.external_payment_id,
                payout_status: PAYOUT_STATUS.InProgress,
                status: 1,
              },
            })
            break
          }
          case INVOICE_SOURCE_TYPE.PullPayment:
            break
          case INVOICE_SOURCE_TYPE.Sales:
            break
          case INVOICE_SOURCE_TYPE.Wallets:
            break
        }

        invoice_event_datas.push({
          invoice_id: item.id,
          order_id: item.order_id,
          message: `Invoice status is Settled`,
          status: 1,
        })

        const result = await prisma.invoice_events.createMany({
          data: invoice_event_datas,
        })

        if (result.count === 0) {
          continue
        }

        const ownerId = Number(item.user_id)
        if (ownerId) {
          const paidLate =
            item.expiration_at instanceof Date && item.expiration_at.getTime() < Date.now()
          if (paidLate) {
            await createStoreNotification({
              userId: ownerId,
              storeId: item.store_id,
              network: item.network,
              settingId: NOTIFICATION_SETTING_ID.INVOICE_LATE_PAYMENT,
              label: NOTIFICATION_TYPE.Invoice,
              message: `Invoice #${item.order_id} was paid after expiration and is now settled.`,
              url: `/payments/invoices/${item.order_id}`,
            })
          }
          await createStoreNotification({
            userId: ownerId,
            storeId: item.store_id,
            network: item.network,
            settingId: NOTIFICATION_SETTING_ID.INVOICE_SETTLED,
            label: NOTIFICATION_TYPE.Invoice,
            message: `Invoice #${item.order_id} is settled.`,
            url: `/payments/invoices/${item.order_id}`,
          })
        }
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
