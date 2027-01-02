import type { NextApiRequest, NextApiResponse } from 'next'
import { requireApiKey, type ApiKeyContext } from '@/lib/auth'
import type { ResponseData } from '@/pages/api'

export async function requireAgentApiKey(
  req: NextApiRequest,
  res: NextApiResponse<ResponseData>
): Promise<ApiKeyContext | null> {
  return requireApiKey(req, res, req.body?.store_id ?? req.query?.store_id)
}
