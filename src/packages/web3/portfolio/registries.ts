import { CHAINIDS } from '@/packages/constants/blockchain'

export type KnownSpender = {
  address: string
  name: string
  risk: 'low' | 'medium' | 'high'
}

export type DefiPositionToken = {
  address: string
  symbol: string
  name: string
  protocol: string
  category: 'liquid_staking' | 'lending' | 'lp' | 'yield' | 'other'
  decimals: number
}

export type NftCollection = {
  address: string
  name: string
  /** Prefer ERC721Enumerable when true; otherwise Transfer-log indexing. */
  enumerable?: boolean
}

/** Common EVM spenders checked against configured ERC-20 balances. */
export const KNOWN_SPENDERS_BY_CHAIN: Partial<Record<CHAINIDS, KnownSpender[]>> = {
  [CHAINIDS.ETHEREUM]: [
    { address: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D', name: 'Uniswap V2 Router', risk: 'medium' },
    { address: '0xE592427A0AEce92De3Edee1F18E0157C05861564', name: 'Uniswap V3 Router', risk: 'medium' },
    { address: '0x66a9893cC07D91D95644AEDD05D03f95e1dBA8Af', name: 'Uniswap Universal Router', risk: 'medium' },
    { address: '0x1111111254EEB25477B68fb85Ed929f73A960582', name: '1inch v5 Router', risk: 'medium' },
    { address: '0x00000000000000ADc04C56Bf30aC9d3c0aAF14dC', name: 'OpenSea Seaport 1.5', risk: 'medium' },
    { address: '0x000000000022D473030F116dDEE9F6B43aC78BA3', name: 'Permit2', risk: 'high' },
  ],
  [CHAINIDS.ETHEREUM_SEPOLIA]: [
    { address: '0x3bfa4769FB09EEfC5a80D6E87B3B6b334FfD0B18', name: 'Uniswap V3 Router (Sepolia)', risk: 'medium' },
  ],
  [CHAINIDS.BSC]: [
    { address: '0x10ED43C718714eb63d5aA57B78B54704E256024E', name: 'PancakeSwap V2 Router', risk: 'medium' },
    { address: '0x13f4EA83D0bd40E75C8222255bc855a974568Dd4', name: 'PancakeSwap V3 SmartRouter', risk: 'medium' },
    { address: '0x000000000022D473030F116dDEE9F6B43aC78BA3', name: 'Permit2', risk: 'high' },
  ],
  [CHAINIDS.POLYGON]: [
    { address: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff', name: 'QuickSwap Router', risk: 'medium' },
    { address: '0xE592427A0AEce92De3Edee1F18E0157C05861564', name: 'Uniswap V3 Router', risk: 'medium' },
    { address: '0x000000000022D473030F116dDEE9F6B43aC78BA3', name: 'Permit2', risk: 'high' },
  ],
  [CHAINIDS.ARBITRUM_ONE]: [
    { address: '0xE592427A0AEce92De3Edee1F18E0157C05861564', name: 'Uniswap V3 Router', risk: 'medium' },
    { address: '0x1111111254EEB25477B68fb85Ed929f73A960582', name: '1inch v5 Router', risk: 'medium' },
    { address: '0x000000000022D473030F116dDEE9F6B43aC78BA3', name: 'Permit2', risk: 'high' },
  ],
  [CHAINIDS.BASE]: [
    { address: '0x2626664c2603336E57B271c5C0b26F421741e481', name: 'Uniswap V3 Router (Base)', risk: 'medium' },
    { address: '0x000000000022D473030F116dDEE9F6B43aC78BA3', name: 'Permit2', risk: 'high' },
  ],
  [CHAINIDS.OPTIMISM]: [
    { address: '0xE592427A0AEce92De3Edee1F18E0157C05861564', name: 'Uniswap V3 Router', risk: 'medium' },
    { address: '0x000000000022D473030F116dDEE9F6B43aC78BA3', name: 'Permit2', risk: 'high' },
  ],
  [CHAINIDS.AVALANCHE]: [
    { address: '0x60aE616a2155Ee3d9A68541Ba4544862310933d4', name: 'Trader Joe Router', risk: 'medium' },
    { address: '0x000000000022D473030F116dDEE9F6B43aC78BA3', name: 'Permit2', risk: 'high' },
  ],
}

/** Receipt / position tokens used for DeFi tab inventory. */
export const DEFI_TOKENS_BY_CHAIN: Partial<Record<CHAINIDS, DefiPositionToken[]>> = {
  [CHAINIDS.ETHEREUM]: [
    {
      address: '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84',
      symbol: 'stETH',
      name: 'Lido Staked ETH',
      protocol: 'Lido',
      category: 'liquid_staking',
      decimals: 18,
    },
    {
      address: '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0',
      symbol: 'wstETH',
      name: 'Wrapped stETH',
      protocol: 'Lido',
      category: 'liquid_staking',
      decimals: 18,
    },
    {
      address: '0xBe9895146f7AF43049ca1c1AE358B0541Ea49704',
      symbol: 'cbETH',
      name: 'Coinbase Wrapped Staked ETH',
      protocol: 'Coinbase',
      category: 'liquid_staking',
      decimals: 18,
    },
    {
      address: '0x98C23E9d8f34FEFb1B7BD6a91B7FF122F4e16F5c',
      symbol: 'aEthUSDC',
      name: 'Aave Ethereum USDC',
      protocol: 'Aave V3',
      category: 'lending',
      decimals: 6,
    },
    {
      address: '0x4d5F47FA6A74757f35C14fd98381b64Ba2DeD320',
      symbol: 'aEthWETH',
      name: 'Aave Ethereum WETH',
      protocol: 'Aave V3',
      category: 'lending',
      decimals: 18,
    },
    {
      address: '0xCd5fE23C85820F7B72D0926FC9b05b43E359b7ee',
      symbol: 'weETH',
      name: 'Wrapped eETH',
      protocol: 'ether.fi',
      category: 'liquid_staking',
      decimals: 18,
    },
  ],
  [CHAINIDS.BASE]: [
    {
      address: '0x2Ae3F1Ec7F1F5012CFEab0185bfc7aa3cf0DEc22',
      symbol: 'cbETH',
      name: 'Coinbase Wrapped Staked ETH',
      protocol: 'Coinbase',
      category: 'liquid_staking',
      decimals: 18,
    },
    {
      address: '0xc1CBa3fCea344f92D9239c08C0568f6F2F0ee452',
      symbol: 'wstETH',
      name: 'Wrapped stETH',
      protocol: 'Lido',
      category: 'liquid_staking',
      decimals: 18,
    },
  ],
  [CHAINIDS.ARBITRUM_ONE]: [
    {
      address: '0x5979D7b546E38E414F7E9822514be443A4800529',
      symbol: 'wstETH',
      name: 'Wrapped stETH',
      protocol: 'Lido',
      category: 'liquid_staking',
      decimals: 18,
    },
    {
      address: '0x35751007a407ca6FEFfE80b8cB493E666D5D5B96',
      symbol: 'weETH',
      name: 'Wrapped eETH',
      protocol: 'ether.fi',
      category: 'liquid_staking',
      decimals: 18,
    },
  ],
}

/** Optional curated collections used when Alchemy NFT API is unavailable. */
export const NFT_COLLECTIONS_BY_CHAIN: Partial<Record<CHAINIDS, NftCollection[]>> = {
  [CHAINIDS.ETHEREUM]: [
    { address: '0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D', name: 'Bored Ape Yacht Club', enumerable: true },
    { address: '0x60E4d786628Fea6478F785A6d7e704777c86a7c6', name: 'Mutant Ape Yacht Club', enumerable: true },
    { address: '0xED5AF388653567Af2F388E6224dC7C4b3241C544', name: 'Azuki', enumerable: true },
    { address: '0x8a90CAb2b38dba80c64b7734e58Ee1dB38B8992e', name: 'Doodles', enumerable: true },
    { address: '0xb47e3cd837dDF8e4c57F05d70Ab865de6e193BBB', name: 'CryptoPunks' },
  ],
  [CHAINIDS.BASE]: [
    { address: '0x7B47A9e8667B6014609Aec11248a97f2c3C1F9B3', name: 'Onchain Summer (sample)', enumerable: true },
  ],
}

export function alchemyNftNetwork(chainIds: CHAINIDS): string | null {
  switch (chainIds) {
    case CHAINIDS.ETHEREUM:
      return 'eth-mainnet'
    case CHAINIDS.ETHEREUM_SEPOLIA:
      return 'eth-sepolia'
    case CHAINIDS.POLYGON:
      return 'polygon-mainnet'
    case CHAINIDS.POLYGON_TESTNET:
      return 'polygon-amoy'
    case CHAINIDS.ARBITRUM_ONE:
      return 'arb-mainnet'
    case CHAINIDS.ARBITRUM_SEPOLIA:
      return 'arb-sepolia'
    case CHAINIDS.OPTIMISM:
      return 'opt-mainnet'
    case CHAINIDS.OPTIMISM_SEPOLIA:
      return 'opt-sepolia'
    case CHAINIDS.BASE:
      return 'base-mainnet'
    case CHAINIDS.BASE_SEPOLIA:
      return 'base-sepolia'
    case CHAINIDS.AVALANCHE:
      return 'avax-mainnet'
    case CHAINIDS.AVALANCHE_TESTNET:
      return 'avax-fuji'
    case CHAINIDS.BSC:
      return 'bnb-mainnet'
    case CHAINIDS.BSC_TESTNET:
      return 'bnb-testnet'
    default:
      return null
  }
}
