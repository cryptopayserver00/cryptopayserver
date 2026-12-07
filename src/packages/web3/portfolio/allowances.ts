import { Contract, ethers } from 'ethers'
import { CHAINIDS } from '@/packages/constants/blockchain'
import { ERC20Abi } from '../abi/erc20'
import { encodeErc20Approve, bufferEvmGas, EVM_TOKEN_GAS_FLOOR } from '../chain/evm_gas'
import {
  configuredErc20Tokens,
  getEvmProvider,
  isEvmChainIds,
  normalizeAddress,
  topicAddress,
} from './evm'
import { KNOWN_SPENDERS_BY_CHAIN, type KnownSpender } from './registries'

export type TokenAllowanceRow = {
  tokenAddress: string
  tokenSymbol: string
  tokenDecimals: number
  spender: string
  spenderName: string
  risk: KnownSpender['risk'] | 'unknown'
  allowance: string
  allowanceRaw: string
  unlimited: boolean
}

const APPROVAL_TOPIC = ethers.id('Approval(address,address,uint256)')
const MAX_UINT = ethers.MaxUint256
const RECENT_BLOCK_WINDOW = BigInt(40000)

export async function findTokenAllowances(
  chainIds: CHAINIDS,
  owner: string
): Promise<{ supported: boolean; items: TokenAllowanceRow[]; note?: string }> {
  if (!isEvmChainIds(chainIds)) {
    return {
      supported: false,
      items: [],
      note: 'Spending caps are available on EVM networks (Ethereum, BSC, Polygon, Base, …).',
    }
  }

  const ownerAddr = normalizeAddress(owner)
  const provider = await getEvmProvider(chainIds)
  const tokens = configuredErc20Tokens(chainIds)
  const known = KNOWN_SPENDERS_BY_CHAIN[chainIds] || []

  if (tokens.length === 0) {
    return {
      supported: true,
      items: [],
      note: 'No ERC-20 tokens are configured for this network yet.',
    }
  }

  const spenderHints = new Map<string, { name: string; risk: KnownSpender['risk'] | 'unknown' }>()
  for (const s of known) {
    try {
      spenderHints.set(normalizeAddress(s.address).toLowerCase(), { name: s.name, risk: s.risk })
    } catch {
      /* skip bad registry entries */
    }
  }

  // Pull recent Approval logs so we also surface unknown spenders.
  try {
    const latest = BigInt(await provider.getBlockNumber())
    const fromBlock = latest > RECENT_BLOCK_WINDOW ? latest - RECENT_BLOCK_WINDOW : BigInt(0)
    const logs = await provider.getLogs({
      address: tokens.map((t) => t.address),
      fromBlock,
      toBlock: latest,
      topics: [APPROVAL_TOPIC, topicAddress(ownerAddr)],
    })
    for (const log of logs) {
      if (!log.topics[2]) continue
      const spender = normalizeAddress(ethers.dataSlice(log.topics[2], 12))
      const key = spender.toLowerCase()
      if (!spenderHints.has(key)) {
        spenderHints.set(key, { name: 'Unknown spender', risk: 'unknown' })
      }
    }
  } catch (e) {
    console.warn('[allowances] Approval log scan skipped', e)
  }

  // Always include the known spender set even when no logs matched.
  for (const s of known) {
    try {
      const key = normalizeAddress(s.address).toLowerCase()
      if (!spenderHints.has(key)) {
        spenderHints.set(key, { name: s.name, risk: s.risk })
      }
    } catch {
      /* skip */
    }
  }

  const spenders = [...spenderHints.entries()].map(([addr, meta]) => ({
    address: normalizeAddress(addr),
    ...meta,
  }))

  const rows: TokenAllowanceRow[] = []
  await Promise.all(
    tokens.map(async (token) => {
      const contract = new Contract(token.address, ERC20Abi, provider)
      await Promise.all(
        spenders.map(async (spender) => {
          try {
            const raw: bigint = await contract.allowance(ownerAddr, spender.address)
            if (raw <= BigInt(0)) return
            const unlimited = raw >= MAX_UINT / BigInt(2)
            rows.push({
              tokenAddress: token.address,
              tokenSymbol: token.symbol,
              tokenDecimals: token.decimals,
              spender: spender.address,
              spenderName: spender.name,
              risk: spender.risk,
              allowance: unlimited ? 'Unlimited' : ethers.formatUnits(raw, token.decimals),
              allowanceRaw: raw.toString(),
              unlimited,
            })
          } catch {
            /* token may not implement allowance */
          }
        })
      )
    })
  )

  rows.sort((a, b) => {
    const riskRank = { high: 0, medium: 1, unknown: 2, low: 3 } as const
    const ra = riskRank[a.risk] ?? 9
    const rb = riskRank[b.risk] ?? 9
    if (ra !== rb) return ra - rb
    return a.tokenSymbol.localeCompare(b.tokenSymbol)
  })

  return { supported: true, items: rows }
}

export async function revokeTokenAllowance(opts: {
  chainIds: CHAINIDS
  privateKey: string
  owner: string
  tokenAddress: string
  spender: string
}): Promise<string> {
  if (!isEvmChainIds(opts.chainIds)) {
    throw new Error('Revoke is only supported on EVM networks')
  }

  const provider = await getEvmProvider(opts.chainIds)
  const wallet = new ethers.Wallet(opts.privateKey, provider)
  const token = normalizeAddress(opts.tokenAddress)
  const spender = normalizeAddress(opts.spender)
  const owner = normalizeAddress(opts.owner)

  if (wallet.address.toLowerCase() !== owner.toLowerCase()) {
    throw new Error('Private key does not match owner address')
  }

  const data = encodeErc20Approve(spender, BigInt(0))
  let gasLimit = EVM_TOKEN_GAS_FLOOR
  try {
    const estimated = await provider.estimateGas({ from: owner, to: token, data, value: BigInt(0) })
    gasLimit = bufferEvmGas(Number(estimated), EVM_TOKEN_GAS_FLOOR)
  } catch {
    /* keep floor */
  }

  const fee = await provider.getFeeData()
  const tx = await wallet.sendTransaction({
    to: token,
    data,
    value: BigInt(0),
    gasLimit,
    maxFeePerGas: fee.maxFeePerGas ?? undefined,
    maxPriorityFeePerGas: fee.maxPriorityFeePerGas ?? undefined,
    type: 2,
  })
  return tx.hash
}
