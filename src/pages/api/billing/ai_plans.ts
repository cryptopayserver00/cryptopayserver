import type { NextApiRequest, NextApiResponse } from 'next'
import { CorsMiddleware, CorsMethod, HttpMethod, type ResponseData } from '..'
import { rateLimit } from '@/lib/auth'
import { loadAiBillingConfig } from '@/lib/ai/billing'
import { serializeAiPaidPlans } from '@/lib/ai/plans'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)
    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }
    if (
      !(await rateLimit(req, res, {
        scope: 'rl-billing-ai-plans',
        limit: 120,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const billing = await loadAiBillingConfig()
    return res.status(200).json({
      message: '',
      result: true,
      data: {
        billingEnabled: billing.enabled,
        currency: billing.currency,
        crypto: billing.crypto,
        network: billing.network,
        byok: { code: 'byok', usd: 0 },
        plans: serializeAiPaidPlans(),
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ message: 'Internal server error', result: false, data: null })
  }
}
