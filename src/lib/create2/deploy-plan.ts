import { ethFormToTronBase58, toEthFormAddress } from '@/lib/create2/address'
import artifacts from '@/lib/create2/artifacts/deposit.json'
import { TronWeb } from 'tronweb'

/** Rough TRX buffer for two createSmartContract calls when burning energy/bandwidth. */
export const CREATE2_MIN_TRX_RECOMMENDED = 80

export type Create2FundingStatus = {
  trxBalance: string
  trxBalanceNumber: number
  recommendedMinTrx: number
  sufficient: boolean
  warning: string | null
}

export type Create2DeployPlan = {
  network: number
  isMainnet: boolean
  networkLabel: string
  deployerAddress: string
  treasuryAddress: string
  contracts: Array<{
    name: string
    role: string
    bytecodeBytes: number
  }>
  feeLimitSun: number
  notes: string[]
  funding?: Create2FundingStatus
}

function bytecodeByteLength(bytecode: string): number {
  const hex = bytecode.replace(/^0x/i, '')
  return Math.floor(hex.length / 2)
}

function toTronBase58(address: string): string {
  const trimmed = String(address || '').trim()
  if (TronWeb.isAddress(trimmed) && trimmed.startsWith('T')) return trimmed
  return ethFormToTronBase58(toEthFormAddress(trimmed))
}

export function buildCreate2FundingStatus(trxBalanceRaw: string | number): Create2FundingStatus {
  const trxBalanceNumber = Number(trxBalanceRaw)
  const safe = Number.isFinite(trxBalanceNumber) ? trxBalanceNumber : 0
  const sufficient = safe >= CREATE2_MIN_TRX_RECOMMENDED
  return {
    trxBalance: String(trxBalanceRaw ?? '0'),
    trxBalanceNumber: safe,
    recommendedMinTrx: CREATE2_MIN_TRX_RECOMMENDED,
    sufficient,
    warning: sufficient
      ? null
      : `Deployer has only ${safe} TRX; recommend ≥ ${CREATE2_MIN_TRX_RECOMMENDED} TRX (or rented energy) for two contract deploys. Broadcast will fail if bandwidth/energy cannot be paid.`,
  }
}

export function buildCreate2DeployPlan(params: {
  network: number
  deployerAddress: string
  treasuryAddress?: string
  funding?: Create2FundingStatus
}): Create2DeployPlan {
  const isMainnet = params.network === 1
  const treasuryAddress = toTronBase58(params.treasuryAddress || params.deployerAddress)
  const notes = [
    'Two contract deployments will be signed with your store Tron wallet.',
    'Treasury defaults to the deployer address and can sweep future deposits.',
    'After success, escrow CREATE2 addresses are saved automatically.',
  ]
  if (params.funding?.warning) {
    notes.unshift(params.funding.warning)
  } else {
    notes.push(
      `Ensure the wallet has enough TRX/energy (≈${CREATE2_MIN_TRX_RECOMMENDED}+ TRX if burning) for two createSmartContract calls.`
    )
  }
  return {
    network: params.network,
    isMainnet,
    networkLabel: isMainnet ? 'Tron mainnet' : 'Tron Nile testnet',
    deployerAddress: toTronBase58(params.deployerAddress),
    treasuryAddress,
    contracts: [
      {
        name: 'DepositReceiver',
        role: 'Implementation (clone target)',
        bytecodeBytes: bytecodeByteLength(artifacts.DepositReceiver.bytecode),
      },
      {
        name: 'DepositFactory',
        role: 'CREATE2 factory',
        bytecodeBytes: bytecodeByteLength(artifacts.DepositFactory.bytecode),
      },
    ],
    feeLimitSun: 150_000_000,
    notes,
    funding: params.funding,
  }
}
