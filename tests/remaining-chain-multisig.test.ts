import { describe, expect, it } from 'vitest'
import { CHAINS } from '../src/packages/constants/blockchain/chain'
import { depositSchemeForChain, multisigSchemeForChain } from '../src/lib/escrow/chain-capabilities'
import { buildBchMultisigAddress } from '../src/lib/payout/bch-multisig'

const PUBKEYS = [
  '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
  '02c6047f9441ed7d6d3045406e95c07cd85c778e4b8cef3ca7abac09b95c709ee5',
]

describe('remaining-chain deposit and multisig schemes', () => {
  it('maps every CPS payment chain to a deposit and multisig scheme', () => {
    expect(depositSchemeForChain(CHAINS.BITCOIN)).toBe('hd')
    expect(depositSchemeForChain(CHAINS.XRP)).toBe('xrp_tag')
    expect(depositSchemeForChain(CHAINS.TRON)).toBe('create2')
    expect(multisigSchemeForChain(CHAINS.BITCOINCASH)).toBe('utxo_p2sh')
    expect(multisigSchemeForChain(CHAINS.LITECOIN)).toBe('utxo_p2wsh')
    expect(multisigSchemeForChain(CHAINS.SOLANA)).toBe('threshold')
    expect(multisigSchemeForChain(CHAINS.TON)).toBe('threshold')
  })

  it('derives a BCH P2SH cashaddr from compressed public keys', () => {
    const built = buildBchMultisigAddress({
      network: 1,
      threshold: 2,
      signers: PUBKEYS,
    })
    expect(built.address.startsWith('bitcoincash:p')).toBe(true)
    expect(built.redeemScript.length).toBeGreaterThan(70)
  })

})
