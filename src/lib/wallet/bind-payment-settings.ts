import { prisma } from '@/lib/prisma'
import { ETHEREUM_CATEGORY_CHAINS } from '@/packages/constants/blockchain'

/**
 * Point active payment_settings at a newly created address for its chain
 * (and all EVM L2 rows when the address is the shared Ethereum key).
 */
export async function bindPaymentSettingsForAddress(opts: {
  storeId: number
  addressId: number
  chainId: number
  network: number
}): Promise<void> {
  const chainIds = ETHEREUM_CATEGORY_CHAINS.includes(opts.chainId as any)
    ? ETHEREUM_CATEGORY_CHAINS
    : [opts.chainId]

  for (const chainId of chainIds) {
    const paymentSetting = await prisma.payment_settings.findFirst({
      where: {
        chain_id: Number(chainId),
        network: opts.network,
        store_id: opts.storeId,
        status: 1,
      },
      select: { id: true },
    })
    if (!paymentSetting) continue

    await prisma.payment_settings.update({
      where: { id: paymentSetting.id, status: 1 },
      data: { current_used_address_id: opts.addressId },
    })
  }
}
