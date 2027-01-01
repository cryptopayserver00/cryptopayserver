import {
  PAYOUT_PROPOSAL_STATUS,
  PAYOUT_STATUS,
} from '@/packages/constants'
import type { TxClient } from '@/lib/db/row-lock'
import { prisma } from '@/lib/prisma'

type ProposalWriter = Pick<TxClient, 'payout_tx_proposals'> | typeof prisma

const OPEN_PROPOSAL_STATUSES = [
  PAYOUT_PROPOSAL_STATUS.PendingSignatures,
  PAYOUT_PROPOSAL_STATUS.Ready,
]

export async function closeOpenPayoutProposals(
  db: ProposalWriter,
  payoutIds: Array<bigint | number>
): Promise<number> {
  const ids = payoutIds
    .map((id) => BigInt(id))
    .filter((id) => id > BigInt(0))
  if (ids.length === 0) return 0

  const closed = await db.payout_tx_proposals.updateMany({
    where: {
      payout_id: { in: ids },
      status: 1,
      proposal_status: { in: OPEN_PROPOSAL_STATUSES },
    },
    data: {
      proposal_status: PAYOUT_PROPOSAL_STATUS.Cancelled,
    },
  })
  return closed.count
}

export function isExecutablePayoutStatus(status: string | null | undefined): boolean {
  return (
    status === PAYOUT_STATUS.AwaitingPayment || status === PAYOUT_STATUS.InProgress
  )
}
