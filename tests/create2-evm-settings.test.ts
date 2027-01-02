import { describe, expect, it } from 'vitest'
import { CHAINS } from '../src/packages/constants/blockchain/chain'
import {
  buildCreate2ByNetworkUpdate,
  getCreate2BundleForChain,
} from '../src/lib/escrow/create2-settings'
import { isCreate2FactoryChain, isCreate2SupportedChain, isEvmCreate2Chain } from '../src/lib/create2/supported'
import artifacts from '../src/lib/create2/artifacts/deposit-evm.json'
import { packSafeSignatures } from '../src/lib/payout/safe-codec'
import { predictCreate2DepositAddress, buildDepositSalt } from '../src/lib/create2/address'

const baseSettings = {
  id: 1,
  user_id: 1,
  store_id: 1,
  enabled: 2,
  deposit_mode: 'fixed',
  platform_fee_bps: 2000,
  platform_address: '',
  allow_payout_before_release: 2,
  create2_factory_address: 'TLegacyFactory',
  create2_implementation_address: 'TLegacyImpl',
  create2_treasury_address: 'TLegacyTreasury',
  create2_by_network: JSON.stringify({
    '1': {
      factory: 'TTronFactory',
      implementation: 'TTronImpl',
      treasury: 'TTronTreasury',
    },
  }),
  beneficiary_allowlist: '[]',
  require_beneficiary_allowlist: 2,
  payouts_paused: 2,
  auto_sweep: 2,
  status: 1,
}

describe('EVM CREATE2 settings and artifacts', () => {
  it('keeps legacy Tron keys and isolates EVM chain bundles', () => {
    const tron = getCreate2BundleForChain(baseSettings, CHAINS.TRON, 1)
    expect(tron.factory).toBe('TTronFactory')

    const ethEmpty = getCreate2BundleForChain(baseSettings, CHAINS.ETHEREUM, 1)
    expect(ethEmpty.factory).toBe('')

    const update = buildCreate2ByNetworkUpdate({
      current: baseSettings,
      network: 1,
      chainId: CHAINS.ETHEREUM,
      factory: '0xfactory',
      implementation: '0ximplementation',
      treasury: '0xtreasury',
    })
    const next = {
      ...baseSettings,
      create2_by_network: update.create2_by_network,
    }
    const eth = getCreate2BundleForChain(next, CHAINS.ETHEREUM, 1)
    expect(eth.factory).toBe('0xfactory')
    expect(getCreate2BundleForChain(next, CHAINS.TRON, 1).factory).toBe('TTronFactory')
    expect(update.create2_factory_address).toBeUndefined()
  })

  it('supports per-invoice deposits on CPS payment chains and factories on Tron/EVM', () => {
    expect(isCreate2SupportedChain(CHAINS.TRON)).toBe(true)
    expect(isEvmCreate2Chain(CHAINS.ETHEREUM)).toBe(true)
    expect(isEvmCreate2Chain(CHAINS.BASE)).toBe(true)
    expect(isCreate2SupportedChain(CHAINS.BITCOIN)).toBe(true)
    expect(isCreate2SupportedChain(CHAINS.SOLANA)).toBe(true)
    expect(isCreate2FactoryChain(CHAINS.TRON)).toBe(true)
    expect(isCreate2FactoryChain(CHAINS.ETHEREUM)).toBe(true)
    expect(isCreate2FactoryChain(CHAINS.BITCOIN)).toBe(false)
    expect(isCreate2FactoryChain(CHAINS.XRP)).toBe(false)
  })

  it('bundles an EVM 0xff factory artifact distinct from Tron 0x41 bytecode', () => {
    expect(artifacts.create2Prefix.ethereum).toBe('0xff')
    expect(artifacts.DepositFactory.bytecode.startsWith('0x')).toBe(true)
    expect(artifacts.DepositFactory.bytecode.length).toBeGreaterThan(100)
    expect(artifacts.DepositReceiver.bytecode.length).toBeGreaterThan(100)
  })

  it('predicts different CREATE2 addresses on Ethereum vs Tron for the same salt', () => {
    const salt = buildDepositSalt(3, 9)
    const factory = '0x2222222222222222222222222222222222222222'
    const implementation = '0x1111111111111111111111111111111111111111'
    const eth = predictCreate2DepositAddress({
      factoryAddress: factory,
      implementationAddress: implementation,
      salt,
      chainId: CHAINS.ETHEREUM,
    })
    const tron = predictCreate2DepositAddress({
      factoryAddress: factory,
      implementationAddress: implementation,
      salt,
      chainId: CHAINS.TRON,
    })
    expect(eth.displayAddress).not.toBe(tron.ethAddress)
  })

  it('packs Safe signatures in owner-address order', () => {
    const packed = packSafeSignatures([
      { address: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', signature: '0x' + '11'.repeat(65) },
      { address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', signature: '0x' + '22'.repeat(65) },
    ])
    expect(packed.startsWith('0x' + '22'.repeat(65))).toBe(true)
    expect(packed.endsWith('11'.repeat(65))).toBe(true)
  })
})
