import { prisma } from '@/lib/prisma'
import { CHAINS, ETHEREUM_CATEGORY_CHAINS } from '@/packages/constants/blockchain'

/**
 * Resolve the store payment address used for My Assets on a given chain.
 * Ethereum-category chains share the ETH wallet row in `addresses` (chain_id = ETHEREUM).
 */
export async function resolvePaymentAddress(opts: {
  storeId: number
  userId: number
  walletId: number
  chainId: number
  network: number
}): Promise<{ address: string; dbChainId: number } | null> {
  const { storeId, userId, walletId, chainId, network } = opts

  const paymentSetting = await prisma.payment_settings.findFirst({
    where: {
      store_id: storeId,
      chain_id: chainId,
      network,
      status: 1,
    },
    select: { current_used_address_id: true },
  })
  if (!paymentSetting?.current_used_address_id) return null

  const found = await prisma.addresses.findFirst({
    where: {
      id: paymentSetting.current_used_address_id,
      wallet_id: walletId,
      user_id: userId,
      status: 1,
    },
    select: { address: true, chain_id: true },
  })
  if (!found?.address) return null

  let dbChainId = chainId
  if (ETHEREUM_CATEGORY_CHAINS.includes(chainId as CHAINS)) {
    dbChainId = CHAINS.ETHEREUM
  }

  return { address: found.address, dbChainId }
}
