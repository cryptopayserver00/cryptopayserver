import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { LIGHTNINGNAME } from '@/packages/constants/blockchain'
import { LIGHTNING, lightningProbeUrl } from '@/packages/lightning'
import { LNDHUB } from '@/packages/lightning/core/lndhub'
import { requireAuth, rateLimit } from '@/lib/auth'
import { assertSafeHttpUrl } from '@/lib/security/safe-url'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    // POST only — never put macaroon/rune in query strings (access logs / Referer).
    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!(await requireAuth(req, res))) return

    if (!(await rateLimit(req, res, { scope: 'ln-test', limit: 20, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const text = LNDHUB.normalizeConnectionText(String(req.body.text || ''))
    if (!text) {
      return res.status(200).json({ message: 'Invalid text', result: false, data: null })
    }

    const values: Record<string, string> = {}
    String(text)
      .split(';')
      .filter((line) => line.trim() !== '')
      .forEach((line) => {
        const [key, ...valueParts] = line.split('=')
        if (key && valueParts.length > 0) {
          values[key] = valueParts.join('=')
        }
      })

    if (!values || !values['type'] || !values['server']) {
      return res.status(200).json({ message: 'Invalid values', result: false, data: null })
    }

    const type = values['type'].toUpperCase()
    const server = values['server']
    const macaroon = values['macaroon']
    const rune = values['rune']
    const apiKey = values['api-key'] || values['api_key']
    const walletId = values['wallet-id'] || values['wallet_id']
    const certthumbprint = values['certthumbprint'] || walletId

    if (!Object.values(LIGHTNINGNAME).includes(type as LIGHTNINGNAME)) {
      return res.status(200).json({ message: 'Invalid lightning name', result: false, data: null })
    }

    const safeServer = await assertSafeHttpUrl(lightningProbeUrl(type, server), {
      allowHttp: true,
    })
    if (!safeServer.ok) {
      return res.status(200).json({ message: safeServer.message, result: false, data: null })
    }

    const [isAuthorized] = await LIGHTNING.testConnection(
      type as LIGHTNINGNAME,
      server,
      macaroon,
      certthumbprint,
      rune,
      apiKey,
      walletId
    )

    if (!isAuthorized) {
      return res.status(200).json({ message: 'Invalid authorized', result: false, data: null })
    }

    return res.status(200).json({ message: '', result: true, data: null })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
