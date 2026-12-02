import { prisma } from '@/lib/prisma'
import {
  NOTIFICATION_SETTING_ID,
  NOTIFICATION_TYPE,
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

async function loadEnabledIds(userId: number, storeId: number): Promise<Set<number>> {
  const key = `${userId}:${storeId}`
  const hit = settingCache.get(key)
  if (hit && hit.expires > Date.now()) return hit.ids

  const row = await prisma.notification_settings.findFirst({
    where: { user_id: userId, store_id: storeId, status: 1 },
    select: { notifications: true },
  })

  // No preference row yet (e.g. invitee on another store): allow by default.
  if (!row) {
    const all = new Set<number>([-1])
    settingCache.set(key, { ids: all, expires: Date.now() + CACHE_TTL_MS })
    return all
  }

  const ids = new Set<number>()
  if (row.notifications) {
    for (const part of row.notifications.split(',')) {
      const n = Number(String(part).trim())
      if (Number.isFinite(n) && n > 0) ids.add(n)
    }
  }

  settingCache.set(key, { ids, expires: Date.now() + CACHE_TTL_MS })
  return ids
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

/** Login alert for the user's first active store (both networks), if preference allows. */
export async function notifyAccountLogin(userId: number, detail: string): Promise<void> {
  if (!userId) return

  const store = await prisma.stores.findFirst({
    where: { user_id: userId, status: 1 },
    select: { id: true },
    orderBy: { id: 'asc' },
  })
  if (!store) return

  const message = detail.trim() || `New sign-in: ${new Date().toLocaleString()}`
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
        url: '/account?tab=notifications',
        is_seen: 2,
        status: 1,
      })),
    })
  } catch (e) {
    console.error('[notify] notifyAccountLogin failed:', e)
  }
}
