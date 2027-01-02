import { CHAINS } from '@/packages/constants/blockchain/chain'
import {
  isEvmChain,
  isMultisigChain,
  isPerInvoiceDepositChain,
  needsCreate2Factory,
} from '@/lib/escrow/chain-capabilities'

export function isEvmCreate2Chain(chainId: number): boolean {
  return isEvmChain(chainId)
}

export function isCreate2SupportedChain(chainId: number): boolean {
  return isPerInvoiceDepositChain(chainId)
}

export function isCreate2FactoryChain(chainId: number): boolean {
  return needsCreate2Factory(chainId)
}

export function isEvmMultisigChain(chainId: number): boolean {
  return isEvmCreate2Chain(chainId)
}

export function isMultisigSupportedChain(chainId: number): boolean {
  return isMultisigChain(chainId)
}

export function isTronChain(chainId: number): boolean {
  return Number(chainId) === CHAINS.TRON
}
