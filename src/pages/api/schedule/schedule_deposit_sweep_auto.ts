import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { requireCronSecret, withCronLock } from '@/lib/auth'
import { runAutoDepositSweeps } from '@/lib/escrow/sweep-executor'

/**
 * Auto-execute CREATE2 deposit sweep jobs for stores with escrow auto_sweep=1.
 * Only runs when create2_treasury_address matches the store Tron payment hot wallet.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!requireCronSecret(req, res)) return

    const locked = await withCronLock('schedule_deposit_sweep_auto', 55_000, async () => {
      console.info('Schedule Deposit Sweep Auto')
      return runAutoDepositSweeps({ limit: 10 })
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
