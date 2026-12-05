import { prisma } from '@/lib/prisma'
import { DEPOSIT_MODE, ESCROW_STATUS } from '@/packages/constants'
import { getOrCreateEscrowSettings, isEscrowEnabled, normalizeDepositMode } from './settings'

/**
 * After settlement, move the invoice into escrow Held when the store has escrow enabled.
 * Returns the updated invoice (or the original when escrow is off / already held).
 */
export async function applyEscrowHoldAfterSettlement(invoiceId: number) {
  const invoice = await prisma.invoices.findFirst({
    where: { id: invoiceId, status: 1 },
  })
  if (!invoice) return null

  if (invoice.escrow_status === ESCROW_STATUS.Held || invoice.escrow_status === ESCROW_STATUS.Released) {
    return invoice
  }

  const ownerId = Number(invoice.user_id)
  if (!ownerId) return invoice

  const settings = await getOrCreateEscrowSettings(invoice.store_id, ownerId)
  if (!isEscrowEnabled(settings)) {
    if (invoice.escrow_status !== ESCROW_STATUS.None) {
      return prisma.invoices.update({
        where: { id: invoice.id },
        data: { escrow_status: ESCROW_STATUS.None },
      })
    }
    return invoice
  }

  const depositMode = normalizeDepositMode(settings.deposit_mode || invoice.deposit_mode)

  const updated = await prisma.invoices.updateMany({
    where: {
      id: invoice.id,
      status: 1,
      escrow_status: { in: [ESCROW_STATUS.None, ''] },
    },
    data: {
      escrow_status: ESCROW_STATUS.Held,
      deposit_mode: depositMode || DEPOSIT_MODE.Fixed,
      platform_fee_bps: settings.platform_fee_bps,
      held_at: new Date(),
    },
  })

  if (updated.count === 0) {
    return prisma.invoices.findFirst({ where: { id: invoice.id, status: 1 } })
  }

  return prisma.invoices.findFirst({ where: { id: invoice.id, status: 1 } })
}
