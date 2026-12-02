import { CHAINIDS } from './chain'

export type FaucetLink = {
  name: string
  url: string
}

/**
 * Third-party testnet faucets shown on Get Testnet Coins.
 * Cap at 3 links per chain. Prefer official / long-lived sources.
 */
export const TESTNET_FAUCETS: Partial<Record<CHAINIDS, FaucetLink[]>> = {
  [CHAINIDS.BITCOIN_TESTNET]: [
    { name: 'Coinfaucet', url: 'https://coinfaucet.eu/en/btc-testnet/' },
    { name: 'UO1', url: 'https://bitcoinfaucet.uo1.net/' },
    { name: 'Mempool', url: 'https://mempool.space/testnet/faucet' },
  ],
  [CHAINIDS.LITECOIN_TESTNET]: [
    { name: 'Coinfaucet', url: 'https://coinfaucet.eu/en/ltc-testnet/' },
    { name: 'Testnet.help', url: 'https://testnet.help/en/ltcfaucet/testnet' },
    { name: 'UO1', url: 'https://litecoinfaucet.uo1.net/' },
  ],
  [CHAINIDS.XRP_TESTNET]: [
    { name: 'XRPL Faucets', url: 'https://xrpl.org/resources/dev-tools/xrp-faucets' },
    { name: 'Bithomp', url: 'https://test.bithomp.com/faucet' },
    { name: 'Ripple Testnet', url: 'https://faucet.altnet.rippletest.net/accounts' },
  ],
  [CHAINIDS.BITCOINCASH_TESTNET]: [
    { name: 'Coinfaucet', url: 'https://coinfaucet.eu/en/bch-testnet/' },
    { name: 'TBCH', url: 'https://tbch.googol.cash/' },
  ],
  [CHAINIDS.ETHEREUM_SEPOLIA]: [
    { name: 'Google Cloud', url: 'https://cloud.google.com/application/web3/faucet/ethereum/sepolia' },
    { name: 'Alchemy', url: 'https://www.alchemy.com/faucets/ethereum-sepolia' },
    { name: 'QuickNode', url: 'https://faucet.quicknode.com/ethereum/sepolia' },
  ],
  [CHAINIDS.TRON_NILE]: [
    { name: 'Nileex', url: 'https://nileex.io/join/getJoinPage' },
    { name: 'Tron Docs', url: 'https://developers.tron.network/docs/getting-testnet-tokens' },
  ],
  [CHAINIDS.SOLANA_DEVNET]: [
    { name: 'Solana Faucet', url: 'https://faucet.solana.com/' },
    { name: 'SolFaucet', url: 'https://solfaucet.com/' },
    { name: 'QuickNode', url: 'https://faucet.quicknode.com/solana/devnet' },
  ],
  [CHAINIDS.BSC_TESTNET]: [
    { name: 'BNB Chain', url: 'https://www.bnbchain.org/en/testnet-faucet' },
    { name: 'Alchemy', url: 'https://www.alchemy.com/faucets/bnb-testnet' },
    { name: 'QuickNode', url: 'https://faucet.quicknode.com/binance-smart-chain/bnb-testnet' },
  ],
  [CHAINIDS.ARBITRUM_SEPOLIA]: [
    { name: 'Alchemy', url: 'https://www.alchemy.com/faucets/arbitrum-sepolia' },
    { name: 'QuickNode', url: 'https://faucet.quicknode.com/arbitrum/sepolia' },
    { name: 'Chainlink', url: 'https://faucets.chain.link/arbitrum-sepolia' },
  ],
  [CHAINIDS.AVALANCHE_TESTNET]: [
    { name: 'Core Faucet', url: 'https://core.app/tools/testnet-faucet' },
    { name: 'Alchemy', url: 'https://www.alchemy.com/faucets/avalanche-fuji' },
    { name: 'QuickNode', url: 'https://faucet.quicknode.com/avalanche/fuji' },
  ],
  [CHAINIDS.POLYGON_TESTNET]: [
    { name: 'Polygon Faucet', url: 'https://faucet.polygon.technology/' },
    { name: 'Alchemy', url: 'https://www.alchemy.com/faucets/polygon-amoy' },
    { name: 'QuickNode', url: 'https://faucet.quicknode.com/polygon/amoy' },
  ],
  [CHAINIDS.BASE_SEPOLIA]: [
    { name: 'Alchemy', url: 'https://www.alchemy.com/faucets/base-sepolia' },
    { name: 'QuickNode', url: 'https://faucet.quicknode.com/base/sepolia' },
    { name: 'Chainlink', url: 'https://faucets.chain.link/base-sepolia' },
  ],
  [CHAINIDS.OPTIMISM_SEPOLIA]: [
    { name: 'Alchemy', url: 'https://www.alchemy.com/faucets/optimism-sepolia' },
    { name: 'QuickNode', url: 'https://faucet.quicknode.com/optimism/sepolia' },
    { name: 'Superchain', url: 'https://console.optimism.io/faucet' },
  ],
  [CHAINIDS.TON_TESTNET]: [
    { name: 'Testgiver Bot', url: 'https://t.me/testgiver_ton_bot' },
    { name: 'TON Docs', url: 'https://docs.ton.org/v3/guidelines/smart-contracts/howto/testnet' },
  ],
}

export function getTestnetFaucets(chainId: CHAINIDS): FaucetLink[] {
  const links = TESTNET_FAUCETS[chainId] || []
  return links.slice(0, 3)
}
