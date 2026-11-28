import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { GetAllMainnetChainIds, GetAllTestnetChainIds } from '@/utils/web3'
import { BLOCKSCAN } from '@/packages/web3/block_scan'
import { WEB3 } from '@/packages/web3'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireOwnedStore } from '@/lib/auth'

function emptyPage(page: number, pageSize: number) {
  return { transactions: [], page, total: 0, page_size: pageSize }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const owned = await requireOwnedStore(req, res, req.query.store_id, req.query.user_id)
    if (!owned) return

    if (!(await rateLimit(req, res, { scope: 'rl-find_transaction', limit: 120, windowMs: 15 * 60 * 1000 }))) {
      return
    }

    const storeId = owned.storeId

    const chainId =
      req.query.chain_id !== undefined && req.query.chain_id !== ''
        ? Number(req.query.chain_id)
        : 0
    if (req.query.chain_id !== undefined && req.query.chain_id !== '' && !Number.isFinite(chainId)) {
      return res.status(200).json({ message: 'Invalid chainId', result: false, data: null })
    }

    const network = Number(req.query.network)
    if (!network) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    const addressFilter = String(req.query.address || '').trim()
    const page = Math.max(1, Number(req.query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Number(req.query.page_size) || 10))

    // All wallets for this store (not just the first).
    const wallets = await prisma.wallets.findMany({
      where: {
        store_id: storeId,
        status: 1,
      },
      select: {
        id: true,
      },
    })

    if (wallets.length === 0) {
      return res.status(200).json({
        message: '',
        result: true,
        data: emptyPage(page, pageSize),
      })
    }

    const walletIds = wallets.map((w) => w.id)
    const addresses = await prisma.addresses.findMany({
      where: {
        wallet_id: { in: walletIds },
        network: network,
        status: 1,
      },
      select: {
        address: true,
        chain_id: true,
      },
    })

    if (addresses.length === 0) {
      return res.status(200).json({
        message: '',
        result: true,
        data: emptyPage(page, pageSize),
      })
    }

    // Optional address search: only match store-owned addresses (never query arbitrary ones).
    const matched = addressFilter
      ? addresses.filter((a) =>
          String(a.address).toLowerCase().includes(addressFilter.toLowerCase())
        )
      : addresses

    if (matched.length === 0) {
      return res.status(200).json({
        message: '',
        result: true,
        data: emptyPage(page, pageSize),
      })
    }

    // Deduplicate addresses for the node query.
    const uniqueAddresses = Array.from(new Set(matched.map((a) => String(a.address))))

    const chainIds = network === 1 ? GetAllMainnetChainIds() : GetAllTestnetChainIds()
    const formattedChainIds = chainIds.map((id) => `${id}`).join(',')
    const queryChainIds = chainId
      ? WEB3.getChainIds(network === 1, chainId).toString()
      : formattedChainIds

    if (!BLOCKSCAN.isConfigured) {
      return res.status(200).json({
        message: 'Block scan is not configured',
        result: true,
        data: emptyPage(page, pageSize),
      })
    }

    const txs = await BLOCKSCAN.getTransactionsByChainAndAddress(
      queryChainIds,
      uniqueAddresses.join(','),
      page,
      pageSize
    )

    if (!txs) {
      return res.status(200).json({
        message: 'Cannot get txs',
        result: false,
        data: null,
      })
    }

    const list = Array.isArray(txs.transactions) ? txs.transactions : []
    txs.transactions = list.map((item: any) => ({
      ...item,
      chain_id: WEB3.getChains(item.chain_id ?? item.chainId),
    }))

    return res.status(200).json({ message: '', result: true, data: txs })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
