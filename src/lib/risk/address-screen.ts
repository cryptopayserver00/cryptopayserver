import { BLOCKSCAN, type RiskScreenResult } from '@/packages/web3/block_scan'
import { WEB3 } from '@/packages/web3'
import { CHAINS } from '@/packages/constants/blockchain'
import type { AddressScreenDecision } from '@/lib/risk/address-screen-policy'

export type { AmlAction, AddressScreenDecision } from '@/lib/risk/address-screen-policy'
export { outboundBlockMessage, payoutScreeningGate } from '@/lib/risk/address-screen-policy'

function nodeChainId(network: number, chainId: number): number {
  return Number(WEB3.getChainIds(network === 1, chainId as CHAINS))
}

export async function screenStoreAddress(params: {
  network: number
  chainId: number
  address: string
}): Promise<AddressScreenDecision> {
  const address = String(params.address || '').trim()
  if (!address) {
    return { action: 'block', reason: 'Address is required for risk screening' }
  }
  // Standalone CPS without node keeps existing behavior.
  if (!BLOCKSCAN.isConfigured) {
    return { action: 'skipped', reason: 'Blockscan is not configured' }
  }

  const screened = await BLOCKSCAN.screenAddress({
    chainId: nodeChainId(params.network, params.chainId),
    address,
  })
  if (!screened.ok || !screened.data) {
    return {
      action: 'unavailable',
      reason: screened.error || 'Address screening is unavailable',
    }
  }
  const data = screened.data
  if (!data.available || data.action === 'unavailable') {
    return {
      action: 'unavailable',
      reason: data.reason || 'Address screening is unavailable',
      result: data,
    }
  }
  return {
    action: data.action,
    reason: data.reason || data.labels.join(', ') || data.action,
    result: data,
  }
}

export type { RiskScreenResult }
