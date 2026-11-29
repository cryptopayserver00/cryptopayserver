import { prisma } from '@/lib/prisma'
import { sanitizePublicWebsiteUrl, sanitizeStoreLogoUrl } from '@/lib/security/safe-url'
import { CHAINS } from '@/packages/constants/blockchain'
import { FindChainNamesByChains } from '@/utils/web3'
import { isNumericStorePathParam, normalizeStoreSlug } from '@/lib/store/store-slug'

export type PublicStoreProfile = {
  id: number
  slug: string
  name: string
  intro: string
  currency: string
  brandColor: string
  logoUrl: string
  website: string
  networks: string[]
  updatedAt: string
}

function normalizeIntro(raw: unknown): string {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500)
}

function normalizeBrandColor(raw: unknown): string {
  const value = String(raw || '').trim()
  if (/^#[0-9A-Fa-f]{6}$/.test(value)) return value
  if (/^#[0-9A-Fa-f]{3}$/.test(value)) return value
  return '#0F766E'
}

async function loadStoreNetworks(storeId: number): Promise<string[]> {
  const wallet = await prisma.wallets.findFirst({
    where: { store_id: storeId, status: 1 },
    select: { id: true },
  })
  if (!wallet) return []

  const rows = await prisma.addresses.findMany({
    where: { wallet_id: wallet.id, status: 1 },
    select: { chain_id: true },
    distinct: ['chain_id'],
  })

  const names = new Set<string>()
  for (const row of rows) {
    try {
      const name = FindChainNamesByChains(row.chain_id as CHAINS)
      if (name) names.add(name)
    } catch {
      // ignore unknown chain ids
    }
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b))
}

function toPublicProfile(
  store: {
    id: number
    slug: string
    name: string
    intro: string
    currency: string
    brand_color: string
    logo_url: string
    website: string
    updated_at: Date
  },
  networks: string[]
): PublicStoreProfile {
  return {
    id: store.id,
    slug: store.slug,
    name: store.name || 'Store',
    intro: normalizeIntro(store.intro),
    currency: String(store.currency || '').trim(),
    brandColor: normalizeBrandColor(store.brand_color),
    logoUrl: sanitizeStoreLogoUrl(store.logo_url),
    website: sanitizePublicWebsiteUrl(store.website),
    networks,
    updatedAt: store.updated_at.toISOString(),
  }
}

const publicSelect = {
  id: true,
  slug: true,
  name: true,
  intro: true,
  currency: true,
  brand_color: true,
  logo_url: true,
  website: true,
  updated_at: true,
} as const

/**
 * Load a visitor-safe store profile for /s/{slug|id}.
 * Returns null when missing, archived, or unpublished.
 */
export async function loadPublicStoreProfile(
  slugOrId: string | number
): Promise<PublicStoreProfile | null> {
  const raw = String(slugOrId || '').trim()
  if (!raw) return null

  const store = isNumericStorePathParam(raw)
    ? await prisma.stores.findFirst({
        where: { id: Number(raw), status: 1, public_page: 1 },
        select: publicSelect,
      })
    : await prisma.stores.findFirst({
        where: {
          slug: normalizeStoreSlug(raw) || raw.toLowerCase(),
          status: 1,
          public_page: 1,
        },
        select: publicSelect,
      })

  if (!store?.slug) return null

  const networks = await loadStoreNetworks(store.id)
  return toPublicProfile(store, networks)
}

export async function listPublicStoresForSitemap(limit = 5000): Promise<
  Array<{ slug: string; updatedAt: Date }>
> {
  const rows = await prisma.stores.findMany({
    where: {
      status: 1,
      public_page: 1,
      NOT: { slug: '' },
    },
    select: { slug: true, updated_at: true },
    orderBy: { id: 'asc' },
    take: limit,
  })
  return rows.map((row) => ({ slug: row.slug, updatedAt: row.updated_at }))
}

/** @deprecated use listPublicStoresForSitemap */
export async function listPublicStoreIdsForSitemap(limit = 5000) {
  return listPublicStoresForSitemap(limit)
}

export { normalizeIntro }
