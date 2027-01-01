import { createHash, randomBytes } from 'crypto'
import fs from 'fs'
import path from 'path'
import type { NextApiRequest, NextApiResponse } from 'next'
import type { support_conversations, support_messages } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getClientIp } from '@/lib/auth/rate-limit'
import { getSessionFromRequest } from '@/lib/auth/session'
import { useHostPrefixCookies } from '@/lib/auth/constants'
import { informTelegram } from '@/lib/telegram'
import { SITE_URL } from '@/packages/constants/general'

export const SUPPORT_BODY_MAX = 2000
export const SUPPORT_IMAGES_MAX = 4
export const SUPPORT_IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const SUPPORT_IMAGE_ID_RE = /^[a-f0-9]{32}$/
const GUEST_TOKEN_RE = /^[a-f0-9]{64}$/
const GUEST_COOKIE_MAX_AGE = 180 * 24 * 60 * 60
/** Telegram: at most one notification per conversation in this window. */
const NOTIFY_WINDOW_MS = 60 * 1000
const ADMIN_DESK_PATH = '/admin/support'

export const SUPPORT_IMAGE_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
}

export type SupportVisitor = {
  /** Logged-in account, if any. */
  userId: number | null
  /** sha256 of the guest cookie token (kept for guests so a conversation can be linked on login). */
  guestHash: string | null
}

function guestCookieName(): string {
  return useHostPrefixCookies() ? '__Host-cps_support' : 'cps_support'
}

export function hashGuestToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function readCookie(req: NextApiRequest, name: string): string {
  const raw = req.cookies?.[name]
  return typeof raw === 'string' ? raw : ''
}

function secureCookies(): boolean {
  if (useHostPrefixCookies()) return true
  if (process.env.FORCE_SECURE_COOKIES === 'true' || process.env.FORCE_SECURE_COOKIES === '1') return true
  if (process.env.NODE_ENV === 'production') return true
  try {
    return new URL(process.env.APP_BASE_URL || '').protocol === 'https:'
  } catch {
    return false
  }
}

function appendCookie(res: NextApiResponse, cookie: string) {
  const prev = res.getHeader('Set-Cookie')
  const list = Array.isArray(prev) ? prev : prev ? [String(prev)] : []
  res.setHeader('Set-Cookie', [...list, cookie])
}

/**
 * Identify the visitor. Guests get a fresh HttpOnly token on first contact;
 * only its hash is stored.
 */
export async function resolveSupportVisitor(
  req: NextApiRequest,
  res: NextApiResponse,
  opts: { createGuest: boolean }
): Promise<SupportVisitor> {
  const session = await getSessionFromRequest(req)
  const cookieName = guestCookieName()
  let token = readCookie(req, cookieName)
  if (!GUEST_TOKEN_RE.test(token)) token = ''

  if (!token && !session && opts.createGuest) {
    token = randomBytes(32).toString('hex')
    const parts = [
      `${cookieName}=${token}`,
      'Path=/',
      `Max-Age=${GUEST_COOKIE_MAX_AGE}`,
      'HttpOnly',
      'SameSite=Lax',
    ]
    if (secureCookies()) parts.push('Secure')
    appendCookie(res, parts.join('; '))
  }

  return {
    userId: session?.userId ?? null,
    guestHash: token ? hashGuestToken(token) : null,
  }
}

/**
 * Find the visitor's conversation. A guest conversation is attached to the
 * account when the same browser logs in and the account has none yet.
 */
export async function findVisitorConversation(
  visitor: SupportVisitor
): Promise<support_conversations | null> {
  if (visitor.userId) {
    const own = await prisma.support_conversations.findFirst({
      where: { user_id: visitor.userId, status: 1 },
      orderBy: { id: 'desc' },
    })
    if (own) return own
    if (!visitor.guestHash) return null
    const guest = await prisma.support_conversations.findFirst({
      where: { visitor_token_hash: visitor.guestHash, user_id: null, status: 1 },
    })
    if (!guest) return null
    const user = await prisma.users.findFirst({
      where: { id: visitor.userId, status: 1 },
      select: { email: true, username: true },
    })
    return prisma.support_conversations.update({
      where: { id: guest.id },
      data: {
        user_id: visitor.userId,
        visitor_email: user?.email || guest.visitor_email,
        visitor_name: guest.visitor_name || user?.username || '',
      },
    })
  }
  if (!visitor.guestHash) return null
  return prisma.support_conversations.findFirst({
    where: { visitor_token_hash: visitor.guestHash, user_id: null, status: 1 },
  })
}

function clip(value: unknown, max: number): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

export function normalizeSupportBody(raw: unknown): string | null {
  const body = String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .trim()
  if (body.length > SUPPORT_BODY_MAX) return null
  return body
}

export function normalizeImageIds(raw: unknown): string[] | null {
  if (raw == null) return []
  if (!Array.isArray(raw) || raw.length > SUPPORT_IMAGES_MAX) return null
  const ids = raw.map((v) => String(v || ''))
  if (ids.some((id) => !SUPPORT_IMAGE_ID_RE.test(id))) return null
  return Array.from(new Set(ids))
}

export function parseImages(json: string): string[] {
  try {
    const v = JSON.parse(json)
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function supportImageUrl(imageId: string): string {
  return `/api/support/image?id=${imageId}`
}

export function serializeSupportMessage(row: support_messages) {
  return {
    id: row.id,
    sender: row.sender,
    body: row.body,
    images: parseImages(row.images).map((id) => ({ id, url: supportImageUrl(id) })),
    createdAt: row.created_at,
  }
}

export function previewOf(body: string, imageCount: number): string {
  const text = body.replace(/\s+/g, ' ').trim()
  const tag = imageCount > 0 ? `[${imageCount} image${imageCount > 1 ? 's' : ''}]` : ''
  return [tag, text].filter(Boolean).join(' ').slice(0, 255)
}

/** Create the conversation on the visitor's first message. */
export async function getOrCreateVisitorConversation(
  visitor: SupportVisitor,
  req: NextApiRequest,
  input: { name?: unknown; email?: unknown; pageUrl?: unknown }
): Promise<support_conversations> {
  const existing = await findVisitorConversation(visitor)
  if (existing) return existing

  let name = clip(input.name, 120)
  let email = clip(input.email, 255)
  if (visitor.userId) {
    const user = await prisma.users.findFirst({
      where: { id: visitor.userId, status: 1 },
      select: { email: true, username: true },
    })
    name = user?.username || name
    email = user?.email || email
  }
  const pageUrl = clip(input.pageUrl, 512)

  return prisma.support_conversations.create({
    data: {
      visitor_token_hash: visitor.userId ? null : visitor.guestHash,
      user_id: visitor.userId,
      visitor_name: name,
      visitor_email: email,
      page_url: pageUrl.startsWith('/') ? pageUrl : '',
      user_agent: clip(req.headers['user-agent'], 512),
      ip: getClientIp(req).slice(0, 64),
    },
  })
}

/**
 * Attach uploaded images to the conversation. Only images uploaded by this
 * visitor (and not yet attached elsewhere) are accepted.
 */
export async function claimSupportImages(
  ids: string[],
  conversation: support_conversations,
  visitor: SupportVisitor
): Promise<boolean> {
  if (ids.length === 0) return true
  const rows = await prisma.support_images.findMany({
    where: { image_id: { in: ids }, status: 1 },
  })
  if (rows.length !== ids.length) return false
  for (const row of rows) {
    if (row.conversation_id === conversation.id) continue
    if (row.conversation_id != null) return false
    const ownedByUser = visitor.userId != null && row.uploader_user_id === visitor.userId
    const ownedByGuest = visitor.guestHash != null && row.uploader_hash === visitor.guestHash
    if (!ownedByUser && !ownedByGuest) return false
  }
  await prisma.support_images.updateMany({
    where: { image_id: { in: ids } },
    data: { conversation_id: conversation.id },
  })
  return true
}

export async function appendSupportMessage(params: {
  conversation: support_conversations
  sender: 'visitor' | 'admin'
  adminUserId?: number | null
  body: string
  imageIds: string[]
}): Promise<support_messages> {
  const { conversation, sender } = params
  const message = await prisma.support_messages.create({
    data: {
      conversation_id: conversation.id,
      sender,
      admin_user_id: sender === 'admin' ? (params.adminUserId ?? null) : null,
      body: params.body,
      images: JSON.stringify(params.imageIds),
    },
  })
  await prisma.support_conversations.update({
    where: { id: conversation.id },
    data: {
      last_message_at: message.created_at,
      last_message_preview: previewOf(params.body, params.imageIds.length),
      awaiting_reply: sender === 'visitor' ? 1 : 2,
      conversation_status: 1,
      ...(sender === 'visitor'
        ? { visitor_last_read_id: message.id }
        : { admin_last_read_id: message.id }),
    },
  })
  return message
}

export async function listSupportMessages(conversationId: number, afterId = 0) {
  const rows = await prisma.support_messages.findMany({
    where: { conversation_id: conversationId, status: 1, id: { gt: afterId } },
    orderBy: { id: 'asc' },
    take: 500,
  })
  return rows.map(serializeSupportMessage)
}

export async function countUnreadForVisitor(conversation: support_conversations): Promise<number> {
  return prisma.support_messages.count({
    where: {
      conversation_id: conversation.id,
      sender: 'admin',
      status: 1,
      id: { gt: conversation.visitor_last_read_id },
    },
  })
}

export async function countUnreadForAdmin(conversationId: number, lastReadId: number) {
  return prisma.support_messages.count({
    where: { conversation_id: conversationId, sender: 'visitor', status: 1, id: { gt: lastReadId } },
  })
}

export function supportStorageDir(): string {
  return path.join(process.cwd(), 'storage', 'support')
}

export function supportImagePath(imageId: string, mime: string): string | null {
  const ext = SUPPORT_IMAGE_MIME[mime]
  if (!ext || !SUPPORT_IMAGE_ID_RE.test(imageId)) return null
  return path.join(supportStorageDir(), `${imageId}.${ext}`)
}

/** Detect the image type from its first bytes. */
export function sniffImageMime(buf: Buffer): string | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png'
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.length >= 4 && buf.slice(0, 4).toString('ascii') === 'GIF8') return 'image/gif'
  if (
    buf.length >= 12 &&
    buf.slice(0, 4).toString('ascii') === 'RIFF' &&
    buf.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp'
  }
  return null
}

export async function storeSupportImage(params: {
  buffer: Buffer
  visitor: SupportVisitor
}): Promise<{ id: string; url: string } | null> {
  const mime = sniffImageMime(params.buffer)
  if (!mime || params.buffer.length > SUPPORT_IMAGE_MAX_BYTES) return null
  const id = randomBytes(16).toString('hex')
  const file = supportImagePath(id, mime)
  if (!file) return null
  await fs.promises.mkdir(supportStorageDir(), { recursive: true })
  await fs.promises.writeFile(file, params.buffer, { mode: 0o640 })
  await prisma.support_images.create({
    data: {
      image_id: id,
      uploader_hash: params.visitor.userId ? null : params.visitor.guestHash,
      uploader_user_id: params.visitor.userId,
      mime,
      size: params.buffer.length,
    },
  })
  return { id, url: supportImageUrl(id) }
}

function formatTime(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value || ''
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')} (UTC+8)`
}

export function buildSupportTelegramText(params: {
  conversation: support_conversations
  body: string
  imageCount: number
  sentAt: Date
  firstMessage: boolean
}): string {
  const c = params.conversation
  const who = c.user_id
    ? `${c.visitor_name || 'User'} <${c.visitor_email || '-'}> (user #${c.user_id})`
    : `${c.visitor_name || 'Guest'}${c.visitor_email ? ` <${c.visitor_email}>` : ''} (guest)`
  const lines = [
    `💬 CPS support · ${params.firstMessage ? 'new conversation' : 'new message'} #${c.id}`,
    `From: ${who}`,
    `Time: ${formatTime(params.sentAt)}`,
  ]
  if (c.page_url) lines.push(`Page: ${SITE_URL || ''}${c.page_url}`)
  lines.push('', 'Message:', params.body || '(no text)')
  if (params.imageCount > 0) {
    lines.push(`[${params.imageCount} image${params.imageCount > 1 ? 's' : ''} attached]`)
  }
  lines.push('', `Reply: ${SITE_URL || ''}${ADMIN_DESK_PATH}?c=${c.id}`)
  return lines.join('\n')
}

/** Notify the ops Telegram channel about a visitor message. Never throws. */
export async function notifySupportMessage(
  conversation: support_conversations,
  message: support_messages
): Promise<void> {
  try {
    const now = Date.now()
    const last = conversation.last_notified_at ? conversation.last_notified_at.getTime() : 0
    // A burst of messages sends one notification; the desk shows the rest.
    if (conversation.awaiting_reply === 1 && now - last < NOTIFY_WINDOW_MS) return
    const count = await prisma.support_messages.count({
      where: { conversation_id: conversation.id, sender: 'visitor', status: 1 },
    })
    await prisma.support_conversations.update({
      where: { id: conversation.id },
      data: { last_notified_at: new Date(now) },
    })
    await informTelegram(
      buildSupportTelegramText({
        conversation,
        body: message.body,
        imageCount: parseImages(message.images).length,
        sentAt: message.created_at,
        firstMessage: count <= 1,
      })
    )
  } catch (e) {
    console.error('[support] telegram notify failed', e)
  }
}
