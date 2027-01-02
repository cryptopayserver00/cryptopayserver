import { CHAINS, ETHEREUM_CATEGORY_CHAINS } from '@/packages/constants/blockchain/chain'

export const CPS_PAYMENT_CHAINS: CHAINS[] = [
  CHAINS.BITCOIN,
  CHAINS.LITECOIN,
  CHAINS.XRP,
  CHAINS.BITCOINCASH,
  CHAINS.ETHEREUM,
  CHAINS.TRON,
  CHAINS.SOLANA,
  CHAINS.BSC,
  CHAINS.ARBITRUM,
  CHAINS.AVALANCHE,
  CHAINS.POLYGON,
  CHAINS.BASE,
  CHAINS.OPTIMISM,
  CHAINS.TON,
  CHAINS.ARBITRUMNOVA,
]

export type DepositScheme = 'create2' | 'hd' | 'xrp_tag'
export type MultisigScheme =
  | 'tron_permission'
  | 'safe'
  | 'utxo_p2wsh'
  | 'utxo_p2sh'
  | 'xrp_signerlist'
  | 'threshold'

export function isCpsPaymentChain(chainId: number): boolean {
  return CPS_PAYMENT_CHAINS.includes(Number(chainId) as CHAINS)
}

export function isEvmChain(chainId: number): boolean {
  return ETHEREUM_CATEGORY_CHAINS.includes(Number(chainId) as CHAINS)
}

export function isUtxoChain(chainId: number): boolean {
  const id = Number(chainId)
  return id === CHAINS.BITCOIN || id === CHAINS.LITECOIN || id === CHAINS.BITCOINCASH
}

export function depositSchemeForChain(chainId: number): DepositScheme | null {
  const id = Number(chainId)
  if (id === CHAINS.TRON || isEvmChain(id)) return 'create2'
  if (id === CHAINS.XRP) return 'xrp_tag'
  if (
    id === CHAINS.BITCOIN ||
    id === CHAINS.LITECOIN ||
    id === CHAINS.BITCOINCASH ||
    id === CHAINS.SOLANA ||
    id === CHAINS.TON
  ) {
    return 'hd'
  }
  return null
}

export function needsCreate2Factory(chainId: number): boolean {
  return depositSchemeForChain(chainId) === 'create2'
}

export function isPerInvoiceDepositChain(chainId: number): boolean {
  return depositSchemeForChain(chainId) != null
}

export function multisigSchemeForChain(chainId: number): MultisigScheme | null {
  const id = Number(chainId)
  if (id === CHAINS.TRON) return 'tron_permission'
  if (isEvmChain(id)) return 'safe'
  if (id === CHAINS.BITCOIN || id === CHAINS.LITECOIN) return 'utxo_p2wsh'
  if (id === CHAINS.BITCOINCASH) return 'utxo_p2sh'
  if (id === CHAINS.XRP) return 'xrp_signerlist'
  if (id === CHAINS.SOLANA || id === CHAINS.TON) return 'threshold'
  return null
}

export function isMultisigChain(chainId: number): boolean {
  return multisigSchemeForChain(chainId) != null
}

export function signerAddressChainId(chainId: number): number {
  return isEvmChain(chainId) ? CHAINS.ETHEREUM : Number(chainId)
}

export function nativeTickerForChain(chainId: number): string {
  const id = Number(chainId)
  if (id === CHAINS.BITCOIN) return 'BTC'
  if (id === CHAINS.LITECOIN) return 'LTC'
  if (id === CHAINS.BITCOINCASH) return 'BCH'
  if (id === CHAINS.XRP) return 'XRP'
  if (id === CHAINS.TRON) return 'TRX'
  if (id === CHAINS.SOLANA) return 'SOL'
  if (id === CHAINS.TON) return 'TON'
  if (id === CHAINS.BSC) return 'BNB'
  if (id === CHAINS.AVALANCHE) return 'AVAX'
  if (id === CHAINS.POLYGON) return 'POL'
  if (isEvmChain(id)) return 'ETH'
  return ''
}

export function cpsChainNetworkLabel(params: {
  chainId: number
  network: number
  chainName: string
  mainnetLabel: string
  testnetLabel: string
}): string {
  const chainName = String(params.chainName || '').trim() || 'Chain'
  if (params.network === 1) return `${chainName} ${params.mainnetLabel}`
  const id = Number(params.chainId)
  if (id === CHAINS.TRON) return `${chainName} Nile`
  if (
    id === CHAINS.ETHEREUM ||
    id === CHAINS.ARBITRUM ||
    id === CHAINS.BASE ||
    id === CHAINS.OPTIMISM
  ) {
    return `${chainName} Sepolia`
  }
  if (id === CHAINS.SOLANA) return `${chainName} Devnet`
  if (id === CHAINS.POLYGON) return `${chainName} Amoy`
  if (id === CHAINS.AVALANCHE) return `${chainName} Fuji`
  return `${chainName} ${params.testnetLabel}`
}
