import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '..'
import { getSessionFromRequest, isPlatformAdminEmail } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const session = await getSessionFromRequest(req)
    if (!session) {
      return res.status(200).json({ message: '', result: true, data: { isPlatformAdmin: false } })
    }

    const user = await prisma.users.findFirst({
      where: { id: session.userId, status: 1 },
      select: { email: true },
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: { isPlatformAdmin: Boolean(user && isPlatformAdminEmail(user.email)) },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
