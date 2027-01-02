import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '../..'
import { rateLimit, requirePlatformAdmin } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import {
  applyPlatformAiBillingUpdate,
  applyPlatformAiUpdate,
  getOrCreatePlatformAiSettings,
  serializePlatformAiSettings,
} from '@/lib/ai/settings'
import { assertSafeAiBaseUrl } from '@/lib/ai/safe-base-url'
import { currentUsagePeriod, loadPlatformUsageTotals } from '@/lib/ai'
import {
  assertBillingAddress,
  listBillingStoreAddresses,
  loadAiBillingConfig,
  resolveBillingPaymentAddress,
} from '@/lib/ai/billing'
import { serializeAiPaidPlans } from '@/lib/ai/plans'

async function loadBillingStoreSummary(storeId: number) {
  if (!storeId) return null
  const store = await prisma.stores.findFirst({
    where: { id: storeId, status: 1 },
    select: { id: true, name: true, slug: true, user_id: true },
  })
  if (!store) return null
  const owner = await prisma.users.findFirst({
    where: { id: store.user_id, status: 1 },
    select: { email: true, username: true },
  })
  return {
    storeId: store.id,
    name: store.name,
    slug: store.slug,
    ownerEmail: owner?.email || '',
    ownerUsername: owner?.username || '',
  }
}

async function billingPayload(row: Awaited<ReturnType<typeof getOrCreatePlatformAiSettings>>) {
  const billing = await loadAiBillingConfig()
  const lookupStoreId = Number(row.billing_configured === 1 ? row.billing_store_id : billing.storeId) || 0
  const lookupChainId = Number(row.billing_configured === 1 ? row.billing_chain_id : billing.chainId) || billing.chainId
  const lookupNetwork = Number(row.billing_configured === 1 ? row.billing_network : billing.network) || billing.network
  const resolvedAddress = await resolveBillingPaymentAddress({
    ...billing,
    storeId: lookupStoreId,
    chainId: lookupChainId,
    network: lookupNetwork,
    enabled: lookupStoreId > 0,
    address: billing.source === 'database' ? billing.address : '',
  })
  const storeAddresses =
    lookupStoreId > 0
      ? await listBillingStoreAddresses({
          storeId: lookupStoreId,
          chainId: lookupChainId,
          network: lookupNetwork,
        })
      : []
  const billingStore = await loadBillingStoreSummary(lookupStoreId)
  return {
    billingEnabled: billing.enabled,
    billingStoreId: billing.storeId || null,
    billingStore,
    billingChainId: billing.chainId,
    billingNetwork: billing.network,
    billingCrypto: billing.crypto,
    billingCurrency: billing.currency,
    billingAddress: billing.address || resolvedAddress,
    billingResolvedAddress: resolvedAddress,
    billingSource: billing.source,
    billingConfigured: Number(row.billing_configured || 0) === 1,
    billingStoreAddresses: storeAddresses,
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    const admin = await requirePlatformAdmin(req, res)
    if (!admin) return

    if (req.method === HttpMethod.GET) {
      if (
        !(await rateLimit(req, res, {
          scope: 'rl-admin-ai-settings',
          limit: 60,
          windowMs: 15 * 60 * 1000,
        }))
      ) {
        return
      }
      const row = await getOrCreatePlatformAiSettings()
      const usage = await loadPlatformUsageTotals()
      const billing = await billingPayload(row)
      const previewStoreId = Number(req.query.store_id || 0)
      const previewChainId = Number(req.query.chain_id || billing.billingChainId)
      const previewNetwork = Number(req.query.network || billing.billingNetwork) === 2 ? 2 : 1
      if (previewStoreId > 0) {
        billing.billingStoreAddresses = await listBillingStoreAddresses({
          storeId: previewStoreId,
          chainId: previewChainId > 0 ? previewChainId : billing.billingChainId,
          network: previewNetwork,
        })
        if (!billing.billingAddress || req.query.store_id) {
          const preview = await resolveBillingPaymentAddress({
            enabled: true,
            storeId: previewStoreId,
            chainId: previewChainId > 0 ? previewChainId : billing.billingChainId,
            network: previewNetwork,
            crypto: billing.billingCrypto,
            currency: billing.billingCurrency,
            address: String(req.query.address || '').trim(),
            source: 'database',
          })
          billing.billingResolvedAddress = preview
        }
      }
      return res.status(200).json({
        message: '',
        result: true,
        data: {
          ...serializePlatformAiSettings(row),
          periodKey: currentUsagePeriod(),
          usage,
          ...billing,
          plans: serializeAiPaidPlans(),
        },
      })
    }

    if (req.method !== HttpMethod.PUT) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (
      !(await rateLimit(req, res, {
        scope: `admin-ai-settings:${admin.userId}`,
        limit: 30,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const current = await getOrCreatePlatformAiSettings()
    const body = (req.body || {}) as Record<string, unknown>

    if (body.save_billing === true || body.save_billing === 1) {
      const next = applyPlatformAiBillingUpdate(body, current)
      if (next.billing_store_id > 0) {
        const store = await prisma.stores.findFirst({
          where: { id: next.billing_store_id, status: 1 },
          select: { id: true },
        })
        if (!store) {
          return res.status(200).json({ message: 'Billing store was not found', result: false, data: null })
        }
        const payment = await prisma.payment_settings.findFirst({
          where: {
            store_id: next.billing_store_id,
            chain_id: next.billing_chain_id,
            network: next.billing_network,
            status: 1,
          },
          select: { id: true },
        })
        if (!payment) {
          return res.status(200).json({
            message: 'Billing store has no payment settings for the selected chain and network',
            result: false,
            data: null,
          })
        }
        let address = next.billing_address
        if (!address) {
          address = await resolveBillingPaymentAddress({
            enabled: true,
            storeId: next.billing_store_id,
            chainId: next.billing_chain_id,
            network: next.billing_network,
            crypto: next.billing_crypto,
            currency: next.billing_currency,
            address: '',
            source: 'database',
          })
          next.billing_address = address
        }
        const addressCheck = await assertBillingAddress({
          chainId: next.billing_chain_id,
          network: next.billing_network,
          address,
        })
        if (!addressCheck.ok) {
          return res.status(200).json({ message: addressCheck.message, result: false, data: null })
        }
      } else {
        next.billing_address = ''
      }

      const updated = await prisma.platform_ai_settings.update({
        where: { id: 1 },
        data: next,
      })
      return res.status(200).json({
        message: '',
        result: true,
        data: {
          ...serializePlatformAiSettings(updated),
          ...(await billingPayload(updated)),
        },
      })
    }

    const next = applyPlatformAiUpdate(body, current)
    const safe = await assertSafeAiBaseUrl(next.base_url)
    if (!safe.ok) {
      return res.status(200).json({ message: safe.message, result: false, data: null })
    }
    next.base_url = safe.url

    const updated = await prisma.platform_ai_settings.update({
      where: { id: 1 },
      data: next,
    })
    return res.status(200).json({
      message: '',
      result: true,
      data: serializePlatformAiSettings(updated),
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
