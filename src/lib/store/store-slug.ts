/** Reserved public path segments under /s/{slug}. */
const RESERVED_STORE_SLUGS = new Set([
  'api',
  'admin',
  'new',
  'create',
  'settings',
  'www',
  'static',
  'assets',
  'null',
  'undefined',
])

/**
 * Normalize a merchant-chosen store slug for /s/{slug}.
 * Returns null when invalid.
 */
export function normalizeStoreSlug(raw: unknown): string | null {
  const value = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

  if (value.length < 3 || value.length > 48) return null
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) return null
  if (RESERVED_STORE_SLUGS.has(value)) return null
  // Pure numeric slugs collide with legacy /s/{id} links — disallow.
  if (/^\d+$/.test(value)) return null
  return value
}

/** Build a default slug from store name (+ optional id suffix for uniqueness). */
export function slugifyStoreName(name: string, storeId?: number): string {
  const base =
    normalizeStoreSlug(name) ||
    (storeId ? `store-${storeId}` : null) ||
    `store-${Date.now().toString(36)}`
  return base
}

export function isNumericStorePathParam(value: string): boolean {
  return /^\d+$/.test(String(value || '').trim())
}
