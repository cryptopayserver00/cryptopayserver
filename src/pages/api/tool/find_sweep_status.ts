import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireAuth } from '@/lib/auth'
import { checkChainSweepEnabled, fetchSweepStatus } from '@/packages/web3/sweep_status'
import { FindChainNamesByChains } from '@/utils/web3'
import { CHAINS } from '@/packages/constants/blockchain'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    if (!(await requireAuth(req, res))) return

    if (!(await rateLimit(req, res, { scope: 'rl-find_sweep_status', limit: 120, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const status = await fetchSweepStatus()
    if (!status) {
      return res.status(200).json({
        message: 'Could not load sweep status',
        result: false,
        data: null,
      })
    }

    const chainId =
      req.query.chain_id !== undefined && req.query.chain_id !== ''
        ? Number(req.query.chain_id)
        : 0
    const network =
      req.query.network !== undefined && req.query.network !== ''
        ? Number(req.query.network)
        : 0

    if (chainId && network) {
      const check = await checkChainSweepEnabled(chainId, network)
      return res.status(200).json({
        message: '',
        result: true,
        data: {
          ...status,
          chainId,
          network,
          nodeChainId: check.chainIds,
          chainName: FindChainNamesByChains(chainId as CHAINS),
          enabled: check.ok,
          message: check.ok
            ? 'Blockchain payment monitoring is active for this network.'
            : check.message,
        },
      })
    }

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        ...status,
        enabled: status.openSweepBlock && status.enabledChainIds.length > 0,
        message: status.openSweepBlock
          ? status.enabledChainIds.length > 0
            ? 'Block scanning is enabled for the configured network mode.'
            : 'Block scanning is on, but no chain adapters are enabled.'
          : 'Block scanning is disabled. Incoming on-chain payments cannot be monitored.',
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
