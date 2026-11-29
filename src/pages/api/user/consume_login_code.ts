import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { NOTIFICATION_TYPE } from '@/packages/constants'
import { prisma } from '@/lib/prisma'
import {
  assertSameOrigin,
  consumeLoginCode,
  rateLimit,
  setSessionCookie,
} from '@/lib/auth'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!assertSameOrigin(req, res)) return

    if (!(await rateLimit(req, res, { scope: 'consume-login-code', limit: 20, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const code = String(req.body.code || '')
    const userId = await consumeLoginCode(code)
    if (!userId) {
      return res.status(200).json({
        message: 'Invalid or expired login code',
        result: false,
        data: null,
      })
    }

    const user = await prisma.users.findFirst({
      where: { id: userId, status: 1 },
    })
    if (!user) {
      return res.status(200).json({
        message: 'Invalid or expired login code',
        result: false,
        data: null,
      })
    }

    const stores = await prisma.stores.findMany({
      where: { user_id: user.id, status: 1 },
    })

    if (stores.length > 0) {
      const message = `You signed in with a login code: ${new Date().toLocaleString()}`
      await prisma.notifications.createMany({
        data: [
          {
            user_id: user.id,
            store_id: stores[0].id,
            network: 1,
            label: NOTIFICATION_TYPE.UserUpdates,
            message,
            url: '',
            is_seen: 2,
            status: 1,
          },
          {
            user_id: user.id,
            store_id: stores[0].id,
            network: 2,
            label: NOTIFICATION_TYPE.UserUpdates,
            message,
            url: '',
            is_seen: 2,
            status: 1,
          },
        ],
      })
    }

    // Login codes are issued from an already-authenticated device — skip TOTP here.
    await setSessionCookie(res, user.id, user.password)

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: user.id,
        email: user.email,
        username: user.username,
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
