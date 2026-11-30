import type { NextApiRequest, NextApiResponse } from 'next'
import { WEB3 } from '@/packages/web3'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '@/pages/api'
import { prisma } from '@/lib/prisma'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.body.store_id,
      STORE_PERMISSION.ModifyStores,
      req.body.user_id
    )
    if (!access) return

    if (!(await rateLimit(req, res, { scope: `create_address_book:${access.userId}`, limit: 60, windowMs: 15 * 60 * 1000 }))) {
      return
    }
    const userId = access.userId
    const storeId = access.storeId

    const network = Number(req.body.network)
    if (!network) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }

    const chainId = Number(req.body.chain_id)
    if (!chainId) {
      return res.status(200).json({ message: 'Invalid chainId', result: false, data: null })
    }

    const name = req.body.name
    if (!name) {
      return res.status(200).json({ message: 'Invalid name', result: false, data: null })
    }

    const address = req.body.address
    if (!address) {
      return res.status(200).json({ message: 'Invalid address', result: false, data: null })
    }

    const result = await WEB3.checkAddress(network === 1, chainId, String(address).trim())

    if (!result) {
      return res
        .status(200)
        .json({ message: 'Invalid address for the selected network', result: false, data: null })
    }

    const normalizedAddress = String(address).trim()

    const find_address_book = await prisma.address_books.findFirst({
      where: {
        user_id: userId,
        store_id: storeId,
        chain_id: chainId,
        address: normalizedAddress,
        network: network,
        status: 1,
      },
    })

    if (find_address_book) {
      return res.status(200).json({ message: 'Address already exists', result: false, data: null })
    }

    const address_book = await prisma.address_books.create({
      data: {
        user_id: userId,
        store_id: storeId,
        chain_id: chainId,
        name: String(name).trim(),
        address: normalizedAddress,
        network: network,
        status: 1,
      },
    })

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        id: address_book.id,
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
