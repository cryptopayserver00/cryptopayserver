import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { requireCronSecret, withCronLock } from '@/lib/auth'
import { runAutoPayoutSends } from '@/lib/payout/auto-send'

/**
 * Automated Crypto Sender — EOA broadcast for stores with payout_settings.auto_send=1.
 * Multisig mode is never auto-broadcast. Requires payout.crypto_amount and hot-wallet payment settings.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!requireCronSecret(req, res)) return

    const locked = await withCronLock('schedule_payout_auto_send', 55_000, async () => {
      console.info('Schedule Payout Auto Send')
      return runAutoPayoutSends({ limit: 10 })
    })

    if (!locked.acquired) {
      return res.status(200).json({
        message: 'Busy',
        result: true,
        data: { skipped: true },
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: locked.result,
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
