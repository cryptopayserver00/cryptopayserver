import { ethers } from 'ethers'

export const SAFE_TX_TYPES: Record<string, Array<{ name: string; type: string }>> = {
  SafeTx: [
    { name: 'to', type: 'address' },
    { name: 'value', type: 'uint256' },
    { name: 'data', type: 'bytes' },
    { name: 'operation', type: 'uint8' },
    { name: 'safeTxGas', type: 'uint256' },
    { name: 'baseGas', type: 'uint256' },
    { name: 'gasPrice', type: 'uint256' },
    { name: 'gasToken', type: 'address' },
    { name: 'refundReceiver', type: 'address' },
    { name: 'nonce', type: 'uint256' },
  ],
}

export function packSafeSignatures(
  signatures: Array<{ address: string; signature: string }>
): string {
  const sorted = [...signatures].sort((a, b) =>
    a.address.toLowerCase() < b.address.toLowerCase() ? -1 : 1
  )
  return ethers.concat(sorted.map((row) => row.signature))
}
