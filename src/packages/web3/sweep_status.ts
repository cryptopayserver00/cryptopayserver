import { WEB3 } from '@/packages/web3'
import { BLOCKSCAN, type SweepStatus } from '@/packages/web3/block_scan'
import { CHAINS } from '@/packages/constants/blockchain'

export const SWEEP_DISABLED_MESSAGE =
  'Blockchain payment monitoring is not enabled for this network. Incoming on-chain payments cannot be detected, so invoices and deposits are blocked until block scanning is turned on.'

export const SWEEP_UNAVAILABLE_MESSAGE =
  'Could not verify blockchain payment monitoring status. Invoice creation is blocked until monitoring can be confirmed.'

export type ChainSweepCheck = {
  ok: boolean
  status: SweepStatus | null
  chainIds: number
  message?: string
}

/** Resolve CPS chain enum + network (1 mainnet / 2 testnet) to node chain_id. */
export function resolveNodeChainId(chain: CHAINS | number, network: number): number {
  return Number(WEB3.getChainIds(network === 1, Number(chain) as CHAINS))
}

export async function fetchSweepStatus(): Promise<SweepStatus | null> {
  if (!BLOCKSCAN.isConfigured) {
    return {
      openSweepBlock: false,
      sweepMainnet: false,
      enabledChainIds: [],
      chains: [],
    }
  }
  return BLOCKSCAN.getSweepStatus()
}

export async function checkChainSweepEnabled(
  chain: CHAINS | number,
  network: number
): Promise<ChainSweepCheck> {
  const chainIds = resolveNodeChainId(chain, network)
  const status = await fetchSweepStatus()

  if (!status) {
    return {
      ok: false,
      status: null,
      chainIds,
      message: SWEEP_UNAVAILABLE_MESSAGE,
    }
  }

  const enabled = status.openSweepBlock && status.enabledChainIds.includes(chainIds)
  if (!enabled) {
    const networkLabel = network === 1 ? 'mainnet' : 'testnet'
    return {
      ok: false,
      status,
      chainIds,
      message: `${SWEEP_DISABLED_MESSAGE} (chain monitoring off for ${networkLabel}).`,
    }
  }

  return { ok: true, status, chainIds }
}
