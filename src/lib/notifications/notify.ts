import { prisma } from '@/lib/prisma'
import {
  LEGACY_NOTIFICATION_SETTING_IDS,
  NOTIFICATION_SETTING_ID,
  NOTIFICATION_TYPE,
  NOTIFICATIONS,
  type NotificationSettingId,
} from '@/packages/constants'

type CreateArgs = {
  userId: number
  storeId: number
  network: number
  settingId: NotificationSettingId
  label: string
  message: string
  url?: string
}

const settingCache = new Map<string, { ids: Set<number>; expires: number }>()
const CACHE_TTL_MS = 30_000

function parseNotificationIds(raw: string | null | undefined): Set<number> {
  const ids = new Set<number>()
  if (!raw) return ids
  for (const part of raw.split(',')) {
    const n = Number(String(part).trim())
    if (Number.isFinite(n) && n > 0) ids.add(n)
  }
  return ids
}

/** If the store had every legacy toggle on, enable newly added toggles too. */
export function mergeLegacyAllEnabled(raw: string | null | undefined): {
  value: string
  changed: boolean
} {
  const ids = parseNotificationIds(raw)
  const hadAllLegacy = LEGACY_NOTIFICATION_SETTING_IDS.every((id) => ids.has(id))
  if (!hadAllLegacy) {
    return { value: [...ids].sort((a, b) => a - b).join(','), changed: false }
  }

  let changed = false
  for (const item of NOTIFICATIONS) {
    if (!ids.has(item.id)) {
      ids.add(item.id)
      changed = true
    }
  }
  return { value: [...ids].sort((a, b) => a - b).join(','), changed }
}

async function loadEnabledIds(userId: number, storeId: number): Promise<Set<number>> {
  const key = `${userId}:${storeId}`
  const hit = settingCache.get(key)
  if (hit && hit.expires > Date.now()) return hit.ids

  const row = await prisma.notification_settings.findFirst({
    where: { user_id: userId, store_id: storeId, status: 1 },
    select: { id: true, notifications: true },
  })

  // No preference row yet (e.g. invitee on another store): allow by default.
  if (!row) {
    const all = new Set<number>([-1])
    settingCache.set(key, { ids: all, expires: Date.now() + CACHE_TTL_MS })
    return all
  }

  const merged = mergeLegacyAllEnabled(row.notifications)
  if (merged.changed) {
    await prisma.notification_settings.update({
      where: { id: row.id },
      data: { notifications: merged.value },
    })
  }

  const ids = parseNotificationIds(merged.value)
  settingCache.set(key, { ids, expires: Date.now() + CACHE_TTL_MS })
  return ids
}

export function invalidateNotificationSettingCache(userId?: number, storeId?: number) {
  if (userId && storeId) {
    settingCache.delete(`${userId}:${storeId}`)
    return
  }
  settingCache.clear()
}

export async function isNotificationEnabled(
  userId: number,
  storeId: number,
  settingId: NotificationSettingId
): Promise<boolean> {
  if (!userId || !storeId) return false
  const ids = await loadEnabledIds(userId, storeId)
  if (ids.has(-1)) return true
  return ids.has(settingId)
}

/** Preference-aware in-app notification. Soft-skips when disabled or misconfigured. */
export async function createStoreNotification(args: CreateArgs): Promise<void> {
  const { userId, storeId, network, settingId, label, message, url = '' } = args
  if (!userId || !storeId || !message.trim()) return

  try {
    const enabled = await isNotificationEnabled(userId, storeId, settingId)
    if (!enabled) return

    await prisma.notifications.create({
      data: {
        user_id: userId,
        store_id: storeId,
        network,
        label,
        message: message.trim(),
        url: url || '',
        is_seen: 2,
        status: 1,
      },
    })
  } catch (e) {
    console.error('[notify] createStoreNotification failed:', e)
  }
}

/** Resolve store owner and emit a preference-aware notification. */
export async function createStoreOwnerNotification(args: {
  storeId: number
  network: number
  settingId: NotificationSettingId
  label: string
  message: string
  url?: string
  /** Prefer this user when provided (must own or belong to the store). */
  userId?: number
}): Promise<void> {
  const storeId = Number(args.storeId)
  if (!storeId || !args.message.trim()) return

  let userId = Number(args.userId || 0)
  if (!userId) {
    const store = await prisma.stores.findFirst({
      where: { id: storeId, status: 1 },
      select: { user_id: true },
    })
    userId = Number(store?.user_id || 0)
  }
  if (!userId) return

  await createStoreNotification({
    userId,
    storeId,
    network: args.network === 1 ? 1 : 2,
    settingId: args.settingId,
    label: args.label,
    message: args.message,
    url: args.url,
  })
}

/** Login / security alert for the user's first active store (both networks). */
export async function notifyAccountSecurity(
  userId: number,
  detail: string,
  url = '/account?tab=notifications'
): Promise<void> {
  if (!userId) return

  const store = await prisma.stores.findFirst({
    where: { user_id: userId, status: 1 },
    select: { id: true },
    orderBy: { id: 'asc' },
  })
  if (!store) return

  const message = detail.trim() || `Account security event: ${new Date().toLocaleString()}`
  const enabled = await isNotificationEnabled(
    userId,
    store.id,
    NOTIFICATION_SETTING_ID.ACCOUNT_SECURITY
  )
  if (!enabled) return

  try {
    await prisma.notifications.createMany({
      data: [1, 2].map((network) => ({
        user_id: userId,
        store_id: store.id,
        network,
        label: NOTIFICATION_TYPE.Account,
        message,
        url: url || '/account?tab=notifications',
        is_seen: 2,
        status: 1,
      })),
    })
  } catch (e) {
    console.error('[notify] notifyAccountSecurity failed:', e)
  }
}

/** Login alert for the user's first active store (both networks), if preference allows. */
export async function notifyAccountLogin(userId: number, detail: string): Promise<void> {
  return notifyAccountSecurity(userId, detail)
}
