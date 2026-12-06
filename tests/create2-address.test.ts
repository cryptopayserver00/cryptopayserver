import { describe, expect, it } from 'vitest'
import { concat, getCreate2Address, keccak256 } from 'ethers'
import {
  buildDepositSalt,
  ethFormToTronBase58,
  minimalProxyInitCodeHash,
  predictCreate2DepositAddress,
  toEthFormAddress,
  tronCreate2Address,
} from '../src/lib/create2/address'
import { CHAINS } from '../src/packages/constants/blockchain/chain'

describe('create2 address helpers', () => {
  const implementationEth = '0x1111111111111111111111111111111111111111'
  const factoryEth = '0x2222222222222222222222222222222222222222'

  it('builds a stable salt from store and order ids', () => {
    const a = buildDepositSalt(1, 42)
    const b = buildDepositSalt(1, 42)
    const c = buildDepositSalt(1, 43)
    expect(a).toBe(b)
    expect(a).not.toBe(c)
    expect(a.startsWith('0x')).toBe(true)
    expect(a.length).toBe(66)
  })

  it('matches ethers getCreate2Address for Ethereum (0xff)', () => {
    const salt = buildDepositSalt(9, 1001)
    const predicted = predictCreate2DepositAddress({
      factoryAddress: factoryEth,
      implementationAddress: implementationEth,
      salt,
      chainId: CHAINS.ETHEREUM,
    })
    const expected = getCreate2Address(
      factoryEth,
      salt,
      minimalProxyInitCodeHash(implementationEth)
    ).toLowerCase()
    expect(predicted.ethAddress).toBe(expected)
    expect(predicted.displayAddress).toBe(expected)
  })

  it('uses Tron TIP-26 0x41 prefix (not Ethereum 0xff)', () => {
    const salt = buildDepositSalt(2, 7)
    const initCodeHash = minimalProxyInitCodeHash(implementationEth)
    const predicted = predictCreate2DepositAddress({
      factoryAddress: factoryEth,
      implementationAddress: implementationEth,
      salt,
      chainId: CHAINS.TRON,
    })
    const ethStyle = getCreate2Address(factoryEth, salt, initCodeHash).toLowerCase()
    const tronStyle = tronCreate2Address(factoryEth, salt, initCodeHash)
    const manual = `0x${keccak256(concat(['0x41', factoryEth, salt, initCodeHash])).slice(-40)}`

    expect(tronStyle).toBe(manual)
    expect(predicted.ethAddress).toBe(tronStyle)
    expect(predicted.ethAddress).not.toBe(ethStyle)
    expect(predicted.displayAddress.startsWith('T')).toBe(true)
    expect(toEthFormAddress(predicted.displayAddress)).toBe(predicted.ethAddress)
    expect(ethFormToTronBase58(predicted.ethAddress)).toBe(predicted.displayAddress)
  })
})
