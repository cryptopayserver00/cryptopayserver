import { prisma } from '@/lib/prisma'
import { normalizePayoutMode, parseMultisigSigners } from '@/lib/payout/executor'
import { PAYOUT_MODE } from '@/packages/constants'

export async function getPayoutSettingForChain(params: {
  storeId: number
  userId: number
  chainId: number
  network: number
}) {
  return prisma.payout_settings.findFirst({
    where: {
      store_id: params.storeId,
      user_id: params.userId,
      chain_id: params.chainId,
      network: params.network,
      status: 1,
    },
  })
}

export function serializePayoutSetting(item: {
  id: number
  store_id: number
  user_id: number
  network: number
  chain_id: number
  status: number
  created_at: Date
  updated_at: Date
  show_approve_payout_process: number
  interval: number
  fee_block_target: number
  threshold: number
  payout_mode?: string | null
  multisig_permission_id?: number | null
  multisig_threshold?: number | null
  multisig_signers?: string | null
  multisig_safe_address?: string | null
  auto_send?: number | null
}) {
  const mode = normalizePayoutMode(item.payout_mode || PAYOUT_MODE.Eoa)
  return {
    id: item.id,
    storeId: item.store_id,
    userId: item.user_id,
    network: item.network,
    chainId: item.chain_id,
    status: item.status,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
    showApprovePayoutProcess: item.show_approve_payout_process,
    interval: item.interval,
    feeBlockTarget: item.fee_block_target,
    threshold: item.threshold,
    payoutMode: mode,
    multisigPermissionId: Number(item.multisig_permission_id ?? 2),
    multisigThreshold: Number(item.multisig_threshold ?? 2),
    multisigSigners: parseMultisigSigners(item.multisig_signers || '[]'),
    multisigSafeAddress: String(item.multisig_safe_address || '').trim(),
    autoSend: item.auto_send ?? 2,
  }
}
