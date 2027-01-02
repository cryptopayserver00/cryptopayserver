import {
  BLOCKCHAIN,
  BLOCKCHAINNAMES,
  CHAINNAMES,
  CHAINS,
  COINS,
} from '@/packages/constants/blockchain'
import { EthereumTransactionDetail, SolanaTransactionDetail } from '@/packages/web3/types'

export interface RouteType {
  path: string
  name: string
  title: string
  component: any
  enableSidebar: boolean
  enableHomeHeader: boolean
  enableHomeFooter: boolean
  needLogin: boolean
}

export interface CoinBalanceType {
  [currency: string]: string
}

export interface StoreType {
  id: number
  name: string
  currency: string
  priceSource: string
}

export interface OrderType {
  orderId: number
  amount: number
  buyerEmail: string
  crypto: string
  currency: string
  description: string
  destinationAddress: string
  destinationTag?: number | null
  metadata: string
  notificationEmail: string
  notificationUrl: string
  orderStatus: string
  paid: number
  paymentMethod: string
  createdAt: string
  updatedAt: string
  expirationAt: string
  rate: number
  lightningInvoice: string
  lightningUrl: string
  cryptoAmount: string
  cryptoDecimals?: number
  fromAddress: string
  toAddress: string
  hash: string
  amlStatus?: string
  amlReason?: string | null
  blockTimestamp: number
  network: number
  chainId: number
  qrCodeText: string
  qrLightningCodeText: string
  storeName: string
  storeBrandColor: string
  storeLogoUrl: string
  storeWebsite: string
  storeCustomCssUrl?: string
  sourceType: string
  /** Present for authenticated merchants — use as /invoices/{id}?t=… share link. */
  accessToken?: string
  storeId?: number
  /** Merchant-only escrow fields from find_invoice_by_id / find_invoice_by_order_id. */
  depositMode?: string
  depositSalt?: string | null
  depositFactory?: string | null
  depositDeployed?: number
  escrowStatus?: string
  releaseId?: string | null
  beneficiaryAddress?: string | null
  platformFeeBps?: number | null
  platformCryptoAmount?: number | string | null
  beneficiaryCryptoAmount?: number | string | null
  heldAt?: string | null
  releasedAt?: string | null
  refundedAt?: string | null
  refundedCryptoAmount?: number | string | null
  platformPayoutId?: number | null
  beneficiaryPayoutId?: number | null
  refundPayoutId?: number | null
  /** Public checkout summary; present only when the store shares receipts on checkout. */
  escrowSummary?: {
    status: string
    receipts: Array<{ receiptId: string; type: string; decidedAt: string }>
  }
}

export interface PaymentRequestType {
  userId: number
  storeId: number
  storeName: string
  storeLogoUrl: string
  storeWebsite: string
  storeBrandColor?: string
  storeCustomCssUrl?: string
  priceSource?: string
  paymentRequestId: number
  network: number
  title: string
  amount: number
  currency: string
  memo: string
  expirationAt: string
  paymentRequestStatus: string
  requesCustomerData: string
  showAllowCustomAmount: boolean
  email: string
}

export interface PaymentRequestRowType {
  orderId: number
  amount: number
  currency: string
  orderStatus: string
  accessToken?: string
}

export interface PullPaymentType {
  userId: number
  storeId: number
  pullPaymentId: number
  network: number
  name: string
  storeName: string
  storeLogoUrl: string
  storeWebsite: string
  storeBrandColor?: string
  storeCustomCssUrl?: string
  amount: number
  currency: string
  showAutoApproveClaim: boolean
  description: string
  pullPaymentStatus: string
  createdAt: string
  updatedAt: string
  expirationAt: string
}

export interface PayoutRowType {
  address: string
  chain: number
  chainName: string
  crypto: string
  cryptoAmount: string
  amount: number
  currency: string
  tx: string
  status: string
}

export interface ChainWalletType {
  id: number
  address: string
  type: string
  balance: any
  txUrl: string
  transactions: any[]
}

export interface SolanaWalletType {
  id: number
  address: string
  type: string
  balance: any
  txUrl: string
  transactions: SolanaTransactionDetail[]
}

export interface EvmWalletType {
  id: number
  address: string
  type: string
  balance: any
  txUrl: string
  transactions: EthereumTransactionDetail[]
}

export interface TronWalletType {
  id: number
  address: string
  type: string
  balance: any
  txUrl: string
  transactions: EthereumTransactionDetail[]
  resource: {
    bandwidth: number
    energy: number
  }
}

export interface TronResourceType {
  bandwidth: number
  energy: number
}

export interface XrpWalletType {
  id: number
  address: string
  type: string
  balance: any
  status: number
  txUrl: string
  transactions: EthereumTransactionDetail[]
  trustLine: XrpTrustLineType[]
}

export interface XrpTrustLineType {
  account: string
  balance: string
  currency: string
  limit: string
  limitPeer: string
  noRipple: boolean
  noRipplePeer: boolean
  qualityIn: number
  qualityOut: number
}

export interface XrpFeeType {
  baseFee: number
  medianFee: number
  minimumFee: number
  openLedgerFee: number
}

export interface EvmChainFeeType {
  high: number
  average: number
  low: number
}

export interface EvmMaxPriortyFeeType {
  fast: number
  normal: number
  slow: number
}

export interface UtxoFeeType {
  fastest: number
  halfHour: number
  hour: number
  economy: number
  minimum: number
}

export interface AddressBookRowType {
  id: number
  chainId: number
  isMainnet: boolean
  name: string
  address: string
}

export interface AssetCoinType {
  coin: string
  price: string
  /** Human-unit quantity as decimal string (avoid JS float noise). */
  number: string | number
  unit: string
  balance: string
  marketCap: string
  twentyFourHVol: string
  twentyFourHChange: string
}

export interface AssetWalletType {
  walletId: number
  walletName: string
  address: string
  chainId: CHAINS
  coins: AssetCoinType[]
  totalBalance: string | number
  currency: string
  currencySymbol: string
}

export interface LightningRowType {
  id: number
  balance: string
  text: string
  kind: string
  server: string
  accessToken: string
  refreshToken: string
  enabled: boolean
  showAmountSatoshis: boolean
  showHopHint: boolean
  showUnifyUrlAndQrcode: boolean
  showLnurl: boolean
  showLnurlClassicMode: boolean
  showAllowPayeePassComment: boolean
}

export interface PrivateKeyRowType {
  chainId: number
  isMainnet: boolean
  address: string
  privateKey: string
  view: boolean
}

export type CoinScanStatus = 'scanned' | 'not_scanned' | 'unknown'

export interface BlockchainCoinType {
  chainId: CHAINS
  icon: any
  name: COINS
  isMainCoin: boolean
  address: string
  enabled: boolean
  /** Whether this address is registered with blockscan for invoice matching. */
  scan: CoinScanStatus
}

export interface BlockchainType {
  icon: any
  name: CHAINNAMES
  desc: string
  coins: BlockchainCoinType[]
}
