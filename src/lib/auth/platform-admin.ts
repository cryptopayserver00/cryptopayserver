import type { NextApiRequest, NextApiResponse } from 'next'
import { prisma } from '@/lib/prisma'
import type { ResponseData } from '@/pages/api'
import { forbidden, requireAuth } from './api'

const DEFAULT_PLATFORM_ADMIN_EMAILS = ['viper.aur123@gmail.com']

function parseAdminEmails(raw: string | undefined): string[] {
  const list = String(raw || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
  return list.length > 0 ? list : DEFAULT_PLATFORM_ADMIN_EMAILS
}

export function getPlatformAdminEmails(): string[] {
  return parseAdminEmails(process.env.PLATFORM_ADMIN_EMAILS)
}

export function isPlatformAdminEmail(email: string | null | undefined): boolean {
  const normalized = String(email || '').trim().toLowerCase()
  if (!normalized) return false
  return getPlatformAdminEmails().includes(normalized)
}

export async function requirePlatformAdmin(
  req: NextApiRequest,
  res: NextApiResponse<ResponseData>
): Promise<{ userId: number; email: string } | null> {
  const session = await requireAuth(req, res)
  if (!session) return null

  const user = await prisma.users.findFirst({
    where: { id: session.userId, status: 1 },
    select: { id: true, email: true },
  })
  if (!user || !isPlatformAdminEmail(user.email)) {
    forbidden(res, 'Platform administrator access required')
    return null
  }

  return { userId: user.id, email: user.email }
}
