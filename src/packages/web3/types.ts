import { BigNumberish } from 'ethers'
import { CHAINIDS, CHAINS, COIN, COINS } from '@/packages/constants/blockchain'

export interface WalletAccountType {
  isGenerate: boolean
  mnemonic: string
  account: Array<ChainAccountType>
}

export interface ChainAccountType {
  chain: CHAINS
  address: string
  privateKey?: string
  note?: string
  isMainnet: boolean
}

export enum BTCTYPE {
  NATIVESEGWIT = 'NATIVESEGWIT',
  NESTEDSEGWIT = 'NESTEDSEGWIT',
  TAPROOT = 'TAPROOT',
  LEGACY = 'LEGACY',
}

export interface UnspentTransactionOutput {
  txid: string
  vout: number
  value: number
}

export interface BTCFeeRate {
  fastest: number
  halfHour: number
  hour: number
  economy: number
  minimum: number
}

/** Live Solana cluster snapshot for the wallet network panel. */
export interface SolanaNetworkInfo {
  /** Estimated base fee for a simple transfer, in SOL */
  feePerSignatureSol: number
  feePerSignatureLamports: number
  slot: number
  blockHeight: number
  epoch: number
  slotIndex: number
  slotsInEpoch: number
  /** 0–100 */
  epochProgress: number
  /** Minimum SOL to keep a 0-byte system account rent-exempt */
  rentExemptMinSol: number
  /** Median recent prioritization fee (micro-lamports per CU) */
  priorityFeeMicroLamports: number
}

/** One card in the shared wallet Network panel. */
export interface WalletNetworkMetric {
  key: string
  label: string
  value: string
  hint?: string
  /** Optional 0–100 progress bar (e.g. epoch progress) */
  progress?: number
}

/** Chain-personalized network snapshot for wallet pages. */
export interface WalletNetworkInfo {
  title: string
  subtitle?: string
  clusterLabel?: string
  metrics: WalletNetworkMetric[]
}

export interface ETHGasPrice {
  fast: string
  normal: string
  slow: string
}

export interface ETHMaxPriorityFeePerGas {
  fast: string
  normal: string
  slow: string
}

export interface TransactionDetail {
  hash: string
  from?: string
  to?: string
  value?: string
  asset: string
  fee: string
  type?: TRANSACTIONTYPE
  status: TRANSACTIONSTATUS
  blockTimestamp?: number
  blockNumber?: number
  slot?: number
  url: string
}

export interface EthereumTransactionDetail {
  chainId: number
  address: string
  hash: string
  amount: string
  asset: string
  contractAddress: string
  type: string
  category: string
  status: TRANSACTIONSTATUS
  blockTimestamp: number
}

export interface SolanaTransactionDetail {
  from?: string
  to?: string
  value?: string
  chainId: number
  address: string
  hash: string
  asset: string
  contractAddress: string
  type: 'Send' | 'Received' | 'None'
  status: TRANSACTIONSTATUS
  blockTimestamp: number
}

export enum TRANSACTIONTYPE {
  RECEIVED = 'RECEIVED',
  SEND = 'SEND',
  SWAP = 'SWAP',
}

export enum TRANSACTIONSTATUS {
  PENDING = 'Pending',
  SUCCESS = 'Success',
  FAILED = 'Failed',
}

export type AssetBalance = {
  [key in COINS]: string
}

export enum TRANSACTIONFUNCS {
  GETTXBYHASH = 'eth_getTransactionByHash',
  GETTXRECEIPT = 'eth_getTransactionReceipt',
  GETGASPRICE = 'eth_gasPrice',
  EstimateGas = 'eth_estimateGas',
  MaxPriorityFeePerGas = 'eth_maxPriorityFeePerGas',
  GETNONCE = 'eth_getTransactionCount',
}

export interface ERC20TransactionDetail {
  from: string
  to: string
  hash: string
  asset: COINS
  value: string
}

export interface TransactionRequest {
  to?: string
  from?: string
  nonce?: number

  gasLimit?: number
  gasPrice?: number

  data?: string
  value?: BigNumberish
}

export interface SendTransaction {
  coin: COIN
  from: string
  to: string
  value: string
  privateKey: string
  mnemonic?: string
  gasPrice?: string
  gasLimit?: number
  maxPriorityFeePerGas?: string
  feeRate?: number
  btcType?: BTCTYPE
  nonce?: number
  memo?: string
}

export interface CreateEthereumTransaction {
  privateKey?: string
  from: string
  to: string
  value: string
  contractAddress?: string
  type?: number
  chainId: CHAINIDS
  data?: string
  nonce?: number
  gasPrice?: string
  maxFeePerGas?: string
  gasLimit: number
  maxPriorityFeePerGas?: string
}

export interface CreateSolanaTransaction {
  privateKey?: string
  from: string
  to: string
  value: string
  contractAddress?: string
}

export interface CreateTronTransaction {
  privateKey?: string
  from: string
  to: string
  value: string
  contractAddress?: string
}

export interface CreateTonTransaction {
  mnemonic: string
  privateKey?: string
  from: string
  to: string
  value: string
  contractAddress?: string
  memo: string
}

export interface CreateXrpTransaction {
  mnemonic: string
  from: string
  to: string
  value: string
  contractAddress?: string
  feeRate?: number
}

export interface CreateXrpTrustLineTransaction {
  mnemonic: string
  address: string
  issuer: string
  coin: COINS
  limit: string
}

export interface QRCodeText {
  network: number
  networkString: string
  address: string
  token?: string
  tokenAddress?: string
  amount: string
}
