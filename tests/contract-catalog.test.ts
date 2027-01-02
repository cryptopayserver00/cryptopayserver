import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { keccak256 } from 'ethers'
import {
  CONTRACT_CATALOG,
  cpsContractsForChain,
  currentBytecodeHash,
  factoryContractIdForChain,
  findContract,
  resolveAuditStatus,
} from '../src/lib/contracts/catalog'
import { CHAINS } from '../src/packages/constants/blockchain/chain'

const root = path.resolve(__dirname, '..')

describe('contract catalog', () => {
  it('keeps public Solidity copies identical to repo sources', () => {
    for (const file of ['DepositReceiver.sol', 'DepositFactory.sol', 'DepositFactoryEvm.sol']) {
      const source = readFileSync(path.join(root, 'contracts/deposit', file), 'utf8')
      const published = readFileSync(path.join(root, 'public/contracts/deposit', file), 'utf8')
      expect(published).toBe(source)
    }
  })

  it('hashes bundled bytecode for CPS contracts', () => {
    const receiver = findContract('deposit-receiver')
    const tronFactory = findContract('deposit-factory-tron')
    const evmFactory = findContract('deposit-factory-evm')
    expect(receiver).toBeTruthy()
    expect(currentBytecodeHash(receiver!)).toBe(keccak256(receiver!.bytecode!))
    expect(currentBytecodeHash(tronFactory!)).not.toBe(currentBytecodeHash(evmFactory!))
    expect(receiver!.bytecode).toBe(
      JSON.parse(readFileSync(path.join(root, 'src/lib/create2/artifacts/deposit-evm.json'), 'utf8'))
        .DepositReceiver.bytecode
    )
  })

  it('does not mark CPS contracts as third-party audited without a matching report', () => {
    for (const entry of CONTRACT_CATALOG.filter((item) => item.kind === 'cps')) {
      expect(resolveAuditStatus(entry)).toBe('unaudited')
    }
    expect(resolveAuditStatus(findContract('gnosis-safe')!)).toBe('vendor')
  })

  it('requires firm, report, and matching hash before showing audited', () => {
    const entry = {
      ...findContract('deposit-receiver')!,
      audit: {
        status: 'audited' as const,
        firm: 'Example Audit',
        date: '2027-01-02',
        reportUrl: 'https://example.com/report.pdf',
        bytecodeHash: currentBytecodeHash(findContract('deposit-receiver')!),
      },
    }
    expect(resolveAuditStatus(entry)).toBe('audited')
    expect(
      resolveAuditStatus({
        ...entry,
        audit: { ...entry.audit, bytecodeHash: '0xdead' },
      })
    ).toBe('needs_reaudit')
  })

  it('maps factory contracts by chain', () => {
    expect(factoryContractIdForChain(CHAINS.TRON)).toBe('deposit-factory-tron')
    expect(factoryContractIdForChain(CHAINS.ETHEREUM)).toBe('deposit-factory-evm')
    expect(factoryContractIdForChain(CHAINS.BITCOIN)).toBeNull()
    expect(cpsContractsForChain(CHAINS.TRON).map((item) => item.id)).toEqual([
      'deposit-receiver',
      'deposit-factory-tron',
    ])
  })
})
