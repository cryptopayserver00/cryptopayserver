import { ethers } from 'ethers'
import { ERC20Abi } from '../abi/erc20'

/**
 * Decode ERC-20 transfer(address,uint256) calldata.
 * `decimals` must come from the token contract (tx.to), never from the recipient.
 */
export function decodeErc20Transfer(
  input: string,
  decimals: number
): { to: string; amount: string } {
  const iface = new ethers.Interface(ERC20Abi)
  const result = iface.decodeFunctionData('transfer', input)
  const to = String(result[0])
  const raw = result[1]
  // ethers v6 BigNumberish; support both bigint and legacy _hex shapes.
  const amount = ethers.formatUnits(raw, decimals)
  return { to, amount }
}

/** Ensure EVM tx hashes are 0x-prefixed hex for JSON-RPC. */
export function normalizeEvmTxHash(hash: string): string {
  const raw = String(hash || '').trim()
  if (!raw) return raw
  return raw.startsWith('0x') || raw.startsWith('0X') ? raw : `0x${raw}`
}
