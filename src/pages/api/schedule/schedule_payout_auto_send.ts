import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { requireCronSecret, withCronLock } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { PAYOUT_MODE, PAYOUT_STATUS } from '@/packages/constants'
import { normalizePayoutMode } from '@/lib/payout/executor'

/**
 * Automated Crypto Sender skeleton (EOA only).
 *
 * Selects AwaitingPayment payouts whose store payout_settings.payout_mode is eoa
 * and whose amount meets the configured USD threshold. Does not broadcast yet —
 * full hot-wallet auto-send lands in a later iteration.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!requireCronSecret(req, res)) return

    const locked = await withCronLock('schedule_payout_auto_send', 55_000, async () => {
      console.info('Schedule Payout Auto Send (skeleton)')

      const settings = await prisma.payout_settings.findMany({
        where: { status: 1 },
        select: {
          store_id: true,
          user_id: true,
          chain_id: true,
          network: true,
          payout_mode: true,
          threshold: true,
          interval: true,
        },
      })

      const eoaSettings = settings.filter(
        (row) => normalizePayoutMode(row.payout_mode) === PAYOUT_MODE.Eoa
      )

      let candidateCount = 0
      const samples: Array<{
        payoutId: string
        storeId: number
        chainId: number
        amount: number
        threshold: number
      }> = []

      for (const setting of eoaSettings) {
        if (!(Number(setting.threshold) > 0)) continue

        const payouts = await prisma.payouts.findMany({
          where: {
            store_id: setting.store_id,
            user_id: setting.user_id,
            chain_id: setting.chain_id,
            network: setting.network,
            payout_status: PAYOUT_STATUS.AwaitingPayment,
            status: 1,
          },
          take: 50,
          orderBy: { id: 'asc' },
        })

        for (const payout of payouts) {
          if (!(Number(payout.amount) >= Number(setting.threshold))) continue
          candidateCount += 1
          if (samples.length < 20) {
            samples.push({
              payoutId: String(payout.payout_id),
              storeId: payout.store_id,
              chainId: payout.chain_id,
              amount: payout.amount,
              threshold: setting.threshold,
            })
          }
        }
      }

      return {
        scannedSettings: eoaSettings.length,
        candidateCount,
        samples,
        note: 'Skeleton only — no transactions were broadcast',
      }
    })

    if (!locked) {
      return res.status(200).json({
        message: 'Busy',
        result: true,
        data: { skipped: true },
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: locked,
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
