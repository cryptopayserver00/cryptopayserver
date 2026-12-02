import axios from 'axios'
import { dropsToXrp } from 'xrpl'
import { CHAINS, CHAINNAMES, CHAINIDS } from '@/packages/constants/blockchain'
import { GetNodeApi as GetBtcApi } from '@/utils/chain/btc'
import { GetNodeApi as GetLtcApi } from '@/utils/chain/ltc'
import { GetNodeApi as GetBchApi } from '@/utils/chain/bch'
import { WeiToGwei, FormatCryptoAmount } from '@/utils/number'
import type { WalletNetworkInfo, WalletNetworkMetric } from './types'
import { BTC } from './chain/btc'
import { LTC } from './chain/ltc'
import { BITCOINCASH } from './chain/bitcoincash'
import { SOLANA } from './chain/solana'
import { ETH } from './chain/eth'
import { BSC } from './chain/bsc'
import { ARB } from './chain/arb'
import { ARBNOVA } from './chain/arbnova'
import { AVAX } from './chain/avalanche'
import { POL } from './chain/pol'
import { BASE } from './chain/base'
import { OP } from './chain/op'
import { TRON } from './chain/tron'
import { XRP } from './chain/xrp'
import { TON } from './chain/ton'
import { RPC } from './rpc'

const tipAxios = axios.create({ timeout: 12_000, proxy: false })

function metric(
  key: string,
  label: string,
  value: string,
  hint?: string,
  progress?: number
): WalletNetworkMetric {
  return { key, label, value, hint, progress }
}

function chainTitle(chain: CHAINS): string {
  const map: Partial<Record<CHAINS, string>> = {
    [CHAINS.BITCOIN]: CHAINNAMES.BITCOIN,
    [CHAINS.LITECOIN]: CHAINNAMES.LITECOIN,
    [CHAINS.BITCOINCASH]: CHAINNAMES.BITCOINCASH,
    [CHAINS.ETHEREUM]: CHAINNAMES.ETHEREUM,
    [CHAINS.BSC]: CHAINNAMES.BSC,
    [CHAINS.ARBITRUM]: CHAINNAMES.ARBITRUM,
    [CHAINS.ARBITRUMNOVA]: CHAINNAMES.ARBITRUMNOVA,
    [CHAINS.AVALANCHE]: CHAINNAMES.AVALANCHE,
    [CHAINS.POLYGON]: CHAINNAMES.POLYGON,
    [CHAINS.BASE]: CHAINNAMES.BASE,
    [CHAINS.OPTIMISM]: CHAINNAMES.OPTIMISM,
    [CHAINS.TRON]: CHAINNAMES.TRON,
    [CHAINS.SOLANA]: CHAINNAMES.SOLANA,
    [CHAINS.XRP]: CHAINNAMES.XRP,
    [CHAINS.TON]: CHAINNAMES.TON,
  }
  return map[chain] || 'Network'
}

async function fetchEsploraTipHeight(baseUrl: string): Promise<number | null> {
  if (!baseUrl) return null
  try {
    const { data } = await tipAxios.get(`${baseUrl}/blocks/tip/height`)
    const n = Number(data)
    return Number.isFinite(n) && n > 0 ? n : null
  } catch {
    return null
  }
}

async function fetchEvmBlockNumber(chainIds: CHAINIDS): Promise<number | null> {
  try {
    const response = await RPC.callRPC(chainIds, 'eth_blockNumber', [])
    if (!response?.result) return null
    const n = parseInt(response.result, 16)
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

function evmChainIds(isMainnet: boolean, chain: CHAINS): CHAINIDS | null {
  switch (chain) {
    case CHAINS.ETHEREUM:
      return ETH.getChainIds(isMainnet)
    case CHAINS.BSC:
      return BSC.getChainIds(isMainnet)
    case CHAINS.ARBITRUM:
      return ARB.getChainIds(isMainnet)
    case CHAINS.ARBITRUMNOVA:
      return ARBNOVA.getChainIds()
    case CHAINS.AVALANCHE:
      return AVAX.getChainIds(isMainnet)
    case CHAINS.POLYGON:
      return POL.getChainIds(isMainnet)
    case CHAINS.BASE:
      return BASE.getChainIds(isMainnet)
    case CHAINS.OPTIMISM:
      return OP.getChainIds(isMainnet)
    default:
      return null
  }
}

async function evmGasPrice(isMainnet: boolean, chain: CHAINS) {
  switch (chain) {
    case CHAINS.ETHEREUM:
      return ETH.getGasPrice(isMainnet)
    case CHAINS.BSC:
      return BSC.getGasPrice(isMainnet)
    case CHAINS.ARBITRUM:
      return ARB.getGasPrice(isMainnet)
    case CHAINS.ARBITRUMNOVA:
      return ARBNOVA.getGasPrice()
    case CHAINS.AVALANCHE:
      return AVAX.getGasPrice(isMainnet)
    case CHAINS.POLYGON:
      return POL.getGasPrice(isMainnet)
    case CHAINS.BASE:
      return BASE.getGasPrice(isMainnet)
    case CHAINS.OPTIMISM:
      return OP.getGasPrice(isMainnet)
    default:
      return null
  }
}

async function evmPriorityFee(isMainnet: boolean, chain: CHAINS) {
  try {
    switch (chain) {
      case CHAINS.ETHEREUM:
        return await ETH.getMaxPriorityFeePerGas(isMainnet)
      case CHAINS.ARBITRUM:
        return await ARB.getMaxPriorityFeePerGas(isMainnet)
      case CHAINS.ARBITRUMNOVA:
        return await ARBNOVA.getMaxPriorityFeePerGas()
      case CHAINS.AVALANCHE:
        return await AVAX.getMaxPriorityFeePerGas(isMainnet)
      case CHAINS.POLYGON:
        return await POL.getMaxPriorityFeePerGas(isMainnet)
      case CHAINS.BASE:
        return await BASE.getMaxPriorityFeePerGas(isMainnet)
      case CHAINS.OPTIMISM:
        return await OP.getMaxPriorityFeePerGas(isMainnet)
      default:
        return null
    }
  } catch {
    return null
  }
}

async function buildUtxoInfo(
  isMainnet: boolean,
  chain: CHAINS.BITCOIN | CHAINS.LITECOIN | CHAINS.BITCOINCASH
): Promise<WalletNetworkInfo> {
  const unit = chain === CHAINS.LITECOIN ? 'lit/vB' : 'sat/vB'
  const fee =
    chain === CHAINS.BITCOIN
      ? await BTC.getCurrentFeeRate(isMainnet)
      : chain === CHAINS.LITECOIN
        ? await LTC.getCurrentFeeRate(isMainnet)
        : await BITCOINCASH.getCurrentFeeRate(isMainnet)

  const api =
    chain === CHAINS.BITCOIN
      ? GetBtcApi(isMainnet)
      : chain === CHAINS.LITECOIN
        ? GetLtcApi(isMainnet)
        : GetBchApi(isMainnet)
  const tip = await fetchEsploraTipHeight(api)

  return {
    title: 'Network',
    subtitle: 'Mempool fee estimates and chain tip',
    clusterLabel: isMainnet ? 'Mainnet' : 'Testnet',
    metrics: [
      metric('fastest', 'Fastest', fee?.fastest != null ? `${fee.fastest} ${unit}` : '—', 'Next block priority'),
      metric('halfHour', 'Half hour', fee?.halfHour != null ? `${fee.halfHour} ${unit}` : '—', '≈ 30 min'),
      metric('hour', 'Hour', fee?.hour != null ? `${fee.hour} ${unit}` : '—', '≈ 60 min'),
      metric('economy', 'Economy', fee?.economy != null ? `${fee.economy} ${unit}` : '—', 'Low priority'),
      metric('minimum', 'Minimum', fee?.minimum != null ? `${fee.minimum} ${unit}` : '—', 'Relay floor'),
      metric(
        'tip',
        'Chain tip',
        tip != null ? tip.toLocaleString() : '—',
        'Latest indexed block height'
      ),
    ],
  }
}

async function buildEvmInfo(isMainnet: boolean, chain: CHAINS): Promise<WalletNetworkInfo> {
  const fee = await evmGasPrice(isMainnet, chain)
  const chainIds = evmChainIds(isMainnet, chain)
  const blockNumber = chainIds != null ? await fetchEvmBlockNumber(chainIds) : null
  const priority = await evmPriorityFee(isMainnet, chain)

  const fmtGwei = (wei: string | number | undefined) => {
    const n = Number(wei)
    return Number.isFinite(n) ? `${WeiToGwei(n).toFixed(3)} gwei` : '—'
  }

  const avgWei = Number(fee?.normal)
  const estTransfer =
    Number.isFinite(avgWei) && avgWei > 0
      ? `${FormatCryptoAmount((avgWei * 21_000) / 1e18, 8)} native`
      : '—'

  const metrics: WalletNetworkMetric[] = [
    metric('low', 'Gas · low', fmtGwei(fee?.slow), '≈ 0.95× network gas price'),
    metric('average', 'Gas · average', fmtGwei(fee?.normal), 'Current eth_gasPrice'),
    metric('high', 'Gas · high', fmtGwei(fee?.fast), '≈ 1.2× for faster inclusion'),
    metric('block', 'Block number', blockNumber != null ? blockNumber.toLocaleString() : '—'),
    metric(
      'transfer',
      'Est. transfer fee',
      estTransfer,
      'Simple native transfer @ 21,000 gas × average'
    ),
  ]

  if (priority) {
    metrics.push(
      metric('priority', 'Priority fee', fmtGwei(priority.normal), 'eth_maxPriorityFeePerGas')
    )
  }

  return {
    title: 'Network',
    subtitle: 'Gas tracker and chain head',
    clusterLabel: isMainnet ? 'Mainnet' : 'Testnet',
    metrics,
  }
}

async function buildSolanaInfo(isMainnet: boolean): Promise<WalletNetworkInfo> {
  const info = await SOLANA.getNetworkInfo(isMainnet)
  return {
    title: 'Network',
    subtitle: 'Live cluster snapshot for fees, slot, and rent',
    clusterLabel: isMainnet ? 'Mainnet-beta' : 'Devnet',
    metrics: [
      metric(
        'fee',
        'Fee / signature',
        `${FormatCryptoAmount(info.feePerSignatureSol, 9)} SOL`,
        `${info.feePerSignatureLamports.toLocaleString()} lamports`
      ),
      metric(
        'priority',
        'Priority fee (median)',
        `${info.priorityFeeMicroLamports.toLocaleString()} µLamports/CU`,
        'From recent prioritization fee samples'
      ),
      metric(
        'rent',
        'Rent-exempt minimum',
        `${FormatCryptoAmount(info.rentExemptMinSol, 9)} SOL`,
        'Keep at least this much SOL in an empty account'
      ),
      metric(
        'slot',
        'Slot',
        info.slot ? info.slot.toLocaleString() : '—',
        `Block height ${info.blockHeight ? info.blockHeight.toLocaleString() : '—'}`
      ),
      metric(
        'epoch',
        'Epoch',
        info.epoch.toLocaleString(),
        `${info.slotIndex.toLocaleString()} / ${info.slotsInEpoch.toLocaleString()} slots · ${info.epochProgress.toFixed(1)}%`,
        info.epochProgress
      ),
    ],
  }
}

async function buildTronInfo(isMainnet: boolean): Promise<WalletNetworkInfo> {
  const fee = await TRON.getFeeRate(isMainnet)
  let blockNumber: number | null = null
  try {
    const tronWeb = await TRON.getTronClient(isMainnet)
    const block = await tronWeb.trx.getCurrentBlock()
    blockNumber = Number(block?.block_header?.raw_data?.number) || null
  } catch {
    blockNumber = null
  }

  return {
    title: 'Network',
    subtitle: 'Resource pricing and chain head',
    clusterLabel: isMainnet ? 'Mainnet' : 'Nile',
    metrics: [
      metric('native', 'TRX transfer (burn)', `${fee.native} TRX`, 'If bandwidth is exhausted'),
      metric(
        'token',
        'TRC-20 transfer (burn)',
        `${fee.token} TRX`,
        'Bandwidth + energy if freezes empty'
      ),
      metric('normal', 'Suggested fee', `${fee.normal} TRX`, 'Native transfer reference'),
      metric(
        'block',
        'Block number',
        blockNumber != null ? blockNumber.toLocaleString() : '—'
      ),
    ],
  }
}

async function buildXrpInfo(isMainnet: boolean): Promise<WalletNetworkInfo> {
  const client = XRP.getXrpClient(isMainnet)
  let fee: {
    baseFee: string
    medianFee: string
    minimumFee: string
    openLedgerFee: string
  } | null = null
  let ledgerIndex: number | null = null
  let reserveBase: string | null = null
  let reserveInc: string | null = null

  try {
    await client.connect()
    const [feeResp, infoResp] = await Promise.all([
      client.request({ command: 'fee' }),
      client.request({ command: 'server_info' }),
    ])
    const drops = feeResp.result.drops
    fee = {
      baseFee: String(dropsToXrp(drops.base_fee)),
      medianFee: String(dropsToXrp(drops.median_fee)),
      minimumFee: String(dropsToXrp(drops.minimum_fee)),
      openLedgerFee: String(dropsToXrp(drops.open_ledger_fee)),
    }
    const validated = infoResp.result.info?.validated_ledger
    ledgerIndex = validated?.seq != null ? Number(validated.seq) : null
    if (validated?.reserve_base_xrp != null) reserveBase = String(validated.reserve_base_xrp)
    if (validated?.reserve_inc_xrp != null) reserveInc = String(validated.reserve_inc_xrp)
  } catch (e) {
    console.warn('[XRP] network info partial failure', e)
    try {
      fee = await XRP.getFee(isMainnet)
    } catch {
      fee = null
    }
  } finally {
    try {
      await client.disconnect()
    } catch {
      /* ignore */
    }
  }

  return {
    title: 'Network',
    subtitle: 'XRPL fee schedule and ledger reserves',
    clusterLabel: isMainnet ? 'Mainnet' : 'Testnet',
    metrics: [
      metric('base', 'Base fee', fee ? `${fee.baseFee} XRP` : '—'),
      metric('median', 'Median fee', fee ? `${fee.medianFee} XRP` : '—'),
      metric('minimum', 'Minimum fee', fee ? `${fee.minimumFee} XRP` : '—'),
      metric('open', 'Open ledger fee', fee ? `${fee.openLedgerFee} XRP` : '—'),
      metric(
        'ledger',
        'Validated ledger',
        ledgerIndex != null ? ledgerIndex.toLocaleString() : '—'
      ),
      metric(
        'reserve',
        'Account reserve',
        reserveBase != null ? `${reserveBase} XRP` : '—',
        reserveInc != null ? `+${reserveInc} XRP per object` : 'Base owner reserve'
      ),
    ],
  }
}

async function buildTonInfo(isMainnet: boolean): Promise<WalletNetworkInfo> {
  const refFee = await TON.getFeeRate(isMainnet)
  let seqno: number | null = null
  try {
    const client = TON.getTonClient(isMainnet)
    const info = await client.getMasterchainInfo()
    seqno = Number((info as any)?.latestSeqno ?? (info as any)?.last?.seqno) || null
  } catch {
    seqno = null
  }

  return {
    title: 'Network',
    subtitle: 'Reference fees and masterchain head',
    clusterLabel: isMainnet ? 'Mainnet' : 'Testnet',
    metrics: [
      metric(
        'fee',
        'Reference transfer fee',
        `${FormatCryptoAmount(refFee, 9)} TON`,
        'Typical native transfer; jettons need more'
      ),
      metric('jetton', 'Jetton hint', '~0.05 TON', 'Common jetton transfer gas budget'),
      metric('seqno', 'Masterchain seqno', seqno != null ? seqno.toLocaleString() : '—'),
    ],
  }
}

/**
 * Build a wallet Network panel payload personalized per chain.
 * Soft-fails to an empty metrics list rather than throwing.
 */
export async function getWalletNetworkInfo(
  isMainnet: boolean,
  chain: CHAINS
): Promise<WalletNetworkInfo> {
  const empty: WalletNetworkInfo = {
    title: 'Network',
    subtitle: 'Could not load live metrics',
    clusterLabel: isMainnet ? 'Mainnet' : 'Testnet',
    metrics: [],
  }

  try {
    switch (chain) {
      case CHAINS.BITCOIN:
      case CHAINS.LITECOIN:
      case CHAINS.BITCOINCASH:
        return await buildUtxoInfo(isMainnet, chain)
      case CHAINS.ETHEREUM:
      case CHAINS.BSC:
      case CHAINS.ARBITRUM:
      case CHAINS.ARBITRUMNOVA:
      case CHAINS.AVALANCHE:
      case CHAINS.POLYGON:
      case CHAINS.BASE:
      case CHAINS.OPTIMISM:
        return await buildEvmInfo(isMainnet, chain)
      case CHAINS.SOLANA:
        return await buildSolanaInfo(isMainnet)
      case CHAINS.TRON:
        return await buildTronInfo(isMainnet)
      case CHAINS.XRP:
        return await buildXrpInfo(isMainnet)
      case CHAINS.TON:
        return await buildTonInfo(isMainnet)
      default:
        return {
          ...empty,
          subtitle: `${chainTitle(chain)} network metrics are not available yet`,
        }
    }
  } catch (e) {
    console.warn(`[network_info] failed for chain=${chain}`, e)
    return empty
  }
}
