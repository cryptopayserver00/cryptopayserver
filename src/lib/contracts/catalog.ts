import { keccak256 } from 'ethers'
import tronArtifacts from '@/lib/create2/artifacts/deposit.json'
import evmArtifacts from '@/lib/create2/artifacts/deposit-evm.json'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { isEvmChain } from '@/lib/escrow/chain-capabilities'

export const CONTRACTS_PAGE_PATH = '/security/contracts'
export const GITHUB_REPO_URL = 'https://github.com/cryptopayserver00/cryptopayserver'
export const SAFE_VENDOR_AUDIT_URL = 'https://docs.safefoundation.org/security/audits'

export type ContractKind = 'cps' | 'external'
export type AuditRecordStatus = 'unaudited' | 'in_review' | 'audited'
export type AuditDisplayStatus =
  | 'unaudited'
  | 'in_review'
  | 'audited'
  | 'needs_reaudit'
  | 'vendor'

export type ContractAuditRecord = {
  status: AuditRecordStatus
  firm: string
  date: string
  reportUrl: string
  bytecodeHash: string
}

export type ContractCatalogEntry = {
  id: string
  name: string
  kind: ContractKind
  roleKey: string
  chains: string[]
  sourceFile: string | null
  publicSourcePath: string | null
  githubPath: string | null
  compiler: string | null
  optimized: boolean | null
  runs: number | null
  create2Prefix: string | null
  bytecode: string | null
  abi: unknown[] | null
  audit: ContractAuditRecord
  vendorName: string | null
  vendorAuditUrl: string | null
}

const EMPTY_AUDIT: ContractAuditRecord = {
  status: 'unaudited',
  firm: '',
  date: '',
  reportUrl: '',
  bytecodeHash: '',
}

const TRON_AND_EVM_CHAINS = [
  'Tron',
  'Ethereum',
  'BSC',
  'Arbitrum',
  'Arbitrum Nova',
  'Avalanche',
  'Polygon',
  'Base',
  'Optimism',
]

const EVM_CHAINS = TRON_AND_EVM_CHAINS.filter((name) => name !== 'Tron')

function githubBlob(path: string): string {
  return `${GITHUB_REPO_URL}/blob/master/${path}`
}

export function bytecodeHash(bytecode: string | null | undefined): string {
  if (!bytecode) return ''
  const hex = bytecode.startsWith('0x') ? bytecode : `0x${bytecode}`
  return keccak256(hex)
}

export const CONTRACT_CATALOG: ContractCatalogEntry[] = [
  {
    id: 'deposit-receiver',
    name: 'DepositReceiver',
    kind: 'cps',
    roleKey: 'contracts.roles.depositReceiver',
    chains: TRON_AND_EVM_CHAINS,
    sourceFile: 'DepositReceiver.sol',
    publicSourcePath: '/contracts/deposit/DepositReceiver.sol',
    githubPath: 'contracts/deposit/DepositReceiver.sol',
    compiler: tronArtifacts.compiler,
    optimized: tronArtifacts.optimized,
    runs: tronArtifacts.runs,
    create2Prefix: null,
    bytecode: tronArtifacts.DepositReceiver.bytecode,
    abi: tronArtifacts.DepositReceiver.abi,
    audit: { ...EMPTY_AUDIT },
    vendorName: null,
    vendorAuditUrl: null,
  },
  {
    id: 'deposit-factory-tron',
    name: 'DepositFactory',
    kind: 'cps',
    roleKey: 'contracts.roles.depositFactoryTron',
    chains: ['Tron'],
    sourceFile: 'DepositFactory.sol',
    publicSourcePath: '/contracts/deposit/DepositFactory.sol',
    githubPath: 'contracts/deposit/DepositFactory.sol',
    compiler: tronArtifacts.compiler,
    optimized: tronArtifacts.optimized,
    runs: tronArtifacts.runs,
    create2Prefix: tronArtifacts.create2Prefix.tron,
    bytecode: tronArtifacts.DepositFactory.bytecode,
    abi: tronArtifacts.DepositFactory.abi,
    audit: { ...EMPTY_AUDIT },
    vendorName: null,
    vendorAuditUrl: null,
  },
  {
    id: 'deposit-factory-evm',
    name: 'DepositFactoryEvm',
    kind: 'cps',
    roleKey: 'contracts.roles.depositFactoryEvm',
    chains: EVM_CHAINS,
    sourceFile: 'DepositFactoryEvm.sol',
    publicSourcePath: '/contracts/deposit/DepositFactoryEvm.sol',
    githubPath: 'contracts/deposit/DepositFactoryEvm.sol',
    compiler: evmArtifacts.compiler,
    optimized: evmArtifacts.optimized,
    runs: evmArtifacts.runs,
    create2Prefix: evmArtifacts.create2Prefix.ethereum,
    bytecode: evmArtifacts.DepositFactory.bytecode,
    abi: evmArtifacts.DepositFactory.abi,
    audit: { ...EMPTY_AUDIT },
    vendorName: null,
    vendorAuditUrl: null,
  },
  {
    id: 'gnosis-safe',
    name: 'Gnosis Safe',
    kind: 'external',
    roleKey: 'contracts.roles.gnosisSafe',
    chains: EVM_CHAINS,
    sourceFile: null,
    publicSourcePath: null,
    githubPath: null,
    compiler: null,
    optimized: null,
    runs: null,
    create2Prefix: null,
    bytecode: null,
    abi: null,
    audit: { ...EMPTY_AUDIT },
    vendorName: 'Safe',
    vendorAuditUrl: SAFE_VENDOR_AUDIT_URL,
  },
]

export function listContracts(): ContractCatalogEntry[] {
  return CONTRACT_CATALOG
}

export function findContract(id: string | undefined | null): ContractCatalogEntry | null {
  if (!id) return null
  return CONTRACT_CATALOG.find((item) => item.id === id) ?? null
}

export function contractPagePath(id: string): string {
  return `${CONTRACTS_PAGE_PATH}/${id}`
}

export function githubSourceUrl(entry: ContractCatalogEntry): string | null {
  return entry.githubPath ? githubBlob(entry.githubPath) : null
}

export function currentBytecodeHash(entry: ContractCatalogEntry): string {
  return bytecodeHash(entry.bytecode)
}

export function resolveAuditStatus(entry: ContractCatalogEntry): AuditDisplayStatus {
  if (entry.kind === 'external') return 'vendor'

  const currentHash = currentBytecodeHash(entry)
  const recordedHash = entry.audit.bytecodeHash.trim().toLowerCase()
  const hasReport = Boolean(
    entry.audit.firm.trim() && entry.audit.date.trim() && entry.audit.reportUrl.trim()
  )

  if (entry.audit.status === 'audited' && hasReport && recordedHash && recordedHash === currentHash) {
    return 'audited'
  }
  if (entry.audit.status === 'audited' && recordedHash && recordedHash !== currentHash) {
    return 'needs_reaudit'
  }
  if (entry.audit.status === 'in_review') return 'in_review'
  return 'unaudited'
}

export function cpsContractsForChain(chainId: number): ContractCatalogEntry[] {
  const id = Number(chainId)
  if (id === CHAINS.TRON) {
    return [findContract('deposit-receiver')!, findContract('deposit-factory-tron')!]
  }
  if (isEvmChain(id)) {
    return [findContract('deposit-receiver')!, findContract('deposit-factory-evm')!]
  }
  return []
}

export function factoryContractIdForChain(chainId: number): string | null {
  const id = Number(chainId)
  if (id === CHAINS.TRON) return 'deposit-factory-tron'
  if (isEvmChain(id)) return 'deposit-factory-evm'
  return null
}
