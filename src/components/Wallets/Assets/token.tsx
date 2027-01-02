import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
} from 'lucide-react'
import { PageHeader, PageShell } from '@/components/Layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import TransactionDataGrid from '@/components/DataList/TransactionDataGrid'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { SensitiveValue } from '@/components/Common/SensitiveValue'
import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
  useWalletPresistStore,
} from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { BLOCKCHAIN, BLOCKCHAINNAMES, CHAINS, COINS } from '@/packages/constants/blockchain'
import { FindChainNamesByChains } from '@/utils/web3'
import { COINPAIR, COINTOPAIR } from '@/packages/constants'
import { FormatCryptoDisplay } from '@/utils/number'
import { FormatNumberToEnglish } from '@/utils/strings'
import TradingViewWidget from '@/components/Widget/TradingViewWidget'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'
import { AssetWalletType } from '@/utils/types'
import { useHideSensitiveInfo } from '@/hooks/useHideSensitiveInfo'
import { useWalletReceiveOnly } from '@/hooks/useWalletReceiveOnly'
import { ReceiveOnlyHint } from '@/components/Wallet/ReceiveOnlyHint'

function getSendPath(id: number): string | null {
  switch (id) {
    case CHAINS.BITCOIN:
      return '/wallets/bitcoin/send'
    case CHAINS.LITECOIN:
      return '/wallets/litecoin/send'
    case CHAINS.XRP:
      return '/wallets/xrp/send'
    case CHAINS.BITCOINCASH:
      return '/wallets/bitcoincash/send'
    case CHAINS.ETHEREUM:
    case CHAINS.BSC:
    case CHAINS.ARBITRUM:
    case CHAINS.ARBITRUMNOVA:
    case CHAINS.AVALANCHE:
    case CHAINS.POLYGON:
    case CHAINS.BASE:
    case CHAINS.OPTIMISM:
      return `/wallets/send?chainId=${id}`
    case CHAINS.TRON:
      return '/wallets/tron/send'
    case CHAINS.SOLANA:
      return '/wallets/solana/send'
    case CHAINS.TON:
      return '/wallets/ton/send'
    default:
      return null
  }
}

const AssetsToken = () => {
  const { t } = useTranslation()
  const { receiveOnly } = useWalletReceiveOnly()
  const router = useRouter()
  const { chain, coin } = router.query

  const [chainId, setChainId] = useState<CHAINS>()
  const [useCoin, setUseCoin] = useState<COINS>()
  const [assetWallet, setAssetWallet] = useState<AssetWalletType>()
  const [blockchain, setBlockchain] = useState<BLOCKCHAIN>()
  const [loading, setLoading] = useState(true)
  const [coinPair, setCoinPair] = useState<(typeof COINPAIR)[keyof typeof COINPAIR]>(
    COINPAIR.BTCUSDT
  )

  const { network } = useUserPresistStore(
    useShallow((state) => ({
      network: state.network,
    }))
  )

  const { walletId } = useWalletPresistStore(
    useShallow((state) => ({
      walletId: state.walletId,
    }))
  )

  const { storeId } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
    }))
  )

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const { amount, address } = useHideSensitiveInfo()

  const getAssetWallet = async (
    wid: number,
    sid: number,
    net: string,
    selectedChain: CHAINS,
    selectedCoin: COINS
  ) => {
    try {
      setLoading(true)
      setUseCoin(selectedCoin)
      setChainId(selectedChain)
      setCoinPair(COINTOPAIR[selectedCoin as keyof typeof COINTOPAIR] || COINPAIR.BTCUSDT)

      const found = BLOCKCHAINNAMES.find(
        (item: BLOCKCHAIN) =>
          (net === 'mainnet' ? item.isMainnet : !item.isMainnet) &&
          item.name === FindChainNamesByChains(selectedChain)
      )
      setBlockchain(found)

      const response: any = await axios.get(Http.find_wallet_balance_by_network, {
        params: {
          wallet_id: wid,
          store_id: sid,
          chain_id: selectedChain,
          network: net === 'mainnet' ? 1 : 2,
        },
      })
      if (response.result) {
        setAssetWallet(response.data)
      } else {
        setAssetWallet(undefined)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!router.isReady || !walletId || !storeId) return
    const nextChain = chain ? Number(chain) : CHAINS.BITCOIN
    const nextCoin = (coin as COINS) || COINS.BTC
    void getAssetWallet(walletId, storeId, network, nextChain, nextCoin)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, walletId, storeId, network, chain, coin])

  const activeCoin = assetWallet?.coins.find((item) => item.coin === useCoin)
  const change = Number(activeCoin?.twentyFourHChange ?? 0)
  const coinMeta = blockchain?.coins.find((item) => item.name === useCoin)
  const chainLabel = chainId ? FindChainNamesByChains(chainId) : ''

  const onClickSend = () => {
    if (receiveOnly) {
      setSnackSeverity('error')
      setSnackMessage(t('wallets.receiveOnly.hint'))
      setSnackOpen(true)
      return
    }
    if (!chainId) return
    const path = getSendPath(chainId)
    if (!path) {
      setSnackSeverity('error')
      setSnackMessage(t('wallets.assets.tokenPage.snack.sendUnavailable'))
      setSnackOpen(true)
      return
    }
    window.location.href = path
  }

  const onClickReceive = () => {
    if (!chainId) return
    window.location.href = `/wallets/receive?chainId=${chainId}&storeId=${storeId}&network=${network}`
  }

  const handleCopyAddress = async () => {
    if (!assetWallet?.address) return
    await navigator.clipboard.writeText(String(assetWallet.address))
    setSnackMessage(t('wallets.assets.tokenPage.snack.addressCopied'))
    setSnackSeverity('success')
    setSnackOpen(true)
  }

  if (!walletId || !storeId) {
    return (
      <PageShell>
        <PageHeader
          title={t('wallets.assets.tokenPage.title')}
          description={t('wallets.assets.tokenPage.selectWalletFirst')}
        />
        <Card className="border-dashed">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
            <p className="text-sm text-muted-foreground">{t('wallets.assets.tokenPage.noActiveWallet')}</p>
            <Button asChild>
              <Link href="/wallets/assets">{t('wallets.assets.tokenPage.backToAssets')}</Link>
            </Button>
          </CardContent>
        </Card>
      </PageShell>
    )
  }

  if (loading && !assetWallet) {
    return (
      <PageShell>
        <PageHeader title={t('wallets.assets.tokenPage.title')} />
        <LoadingBlock label={t('wallets.assets.tokenPage.loading')} />
      </PageShell>
    )
  }

  return (
    <PageShell className={cn(loading ? 'opacity-60 pointer-events-none' : '')}>
      {receiveOnly ? <ReceiveOnlyHint className="mb-4" /> : null}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <Link href="/wallets/assets" className="hover:text-foreground hover:underline">
          {t('wallets.assets.tokenPage.breadcrumbAssets')}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />
        <span className="text-foreground">{useCoin || t('wallets.assets.tokenPage.tokenFallback')}</span>
      </nav>

      <PageHeader
        className="-mt-2"
        title={String(useCoin || t('wallets.assets.tokenPage.tokenFallback'))}
        description={t('wallets.assets.tokenPage.description', {
          chain: chainLabel || t('wallets.assets.tokenPage.chainFallback'),
        })}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={onClickSend} className="gap-1.5" disabled={receiveOnly}>
              <ArrowUpRight className="h-4 w-4" />
              {t('wallets.chain.sendLabel')}
            </Button>
            <Button size="sm" variant="secondary" onClick={onClickReceive} className="gap-1.5">
              <ArrowDownLeft className="h-4 w-4" />
              {t('wallets.chain.receiveLabel')}
            </Button>
            {blockchain?.explorerUrl ? (
              <Button size="sm" variant="outline" asChild>
                <a href={blockchain.explorerUrl} target="_blank" rel="noreferrer" className="gap-1.5">
                  {t('wallets.assets.tokenPage.explorer')}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            ) : null}
          </div>
        }
      />

      <Card>
        <CardContent className="pt-6">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('wallets.assets.tokenPage.currentPrice')}
              </p>
              <p className="mt-1 text-3xl font-semibold tracking-tight">
                {assetWallet?.currencySymbol}
                {activeCoin?.price || '0.00'}
              </p>
              <Badge
                variant="outline"
                className={cn(
                  'mt-2 gap-1',
                  change >= 0
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-600'
                )}
              >
                {t('wallets.assets.tokenPage.change24h', {
                  change: FormatCryptoDisplay(change, { decimals: 2 }),
                })}
              </Badge>
            </div>
            {coinMeta?.icon ? (
              <Image src={coinMeta.icon} width={48} height={48} alt="" className="h-12 w-12 rounded-full" />
            ) : null}
          </div>

          <div className="h-[380px] overflow-hidden rounded-lg border bg-muted/20">
            {coinPair ? <TradingViewWidget coinPair={coinPair} /> : null}
          </div>

          <div className="mt-6 grid grid-cols-3 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">{t('wallets.assets.tokenPage.dayChange')}</p>
              <p className={cn('mt-1 font-semibold', change >= 0 ? 'text-emerald-600' : 'text-rose-600')}>
                {FormatCryptoDisplay(activeCoin?.twentyFourHChange ?? 0, { decimals: 2 })}%
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{t('wallets.assets.tokenPage.marketCap')}</p>
              <p className="mt-1 font-semibold">{FormatNumberToEnglish(Number(activeCoin?.marketCap))}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{t('wallets.assets.tokenPage.volume24h')}</p>
              <p className="mt-1 font-semibold">
                {FormatNumberToEnglish(Number(activeCoin?.twentyFourHVol))}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">{t('wallets.assets.tokenPage.holdingsTitle')}</h2>
              <p className="text-sm text-muted-foreground">{t('wallets.assets.tokenPage.holdingsHint')}</p>
            </div>
            {assetWallet?.address ? (
              <Button variant="outline" size="sm" onClick={() => void handleCopyAddress()} className="gap-2">
                <span className="font-mono text-xs">{address(String(assetWallet.address))}</span>
                <Copy className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>

          <div className="space-y-1">
            {(blockchain?.coins ?? []).length === 0 ? (
              <div className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
                {t('wallets.assets.tokenPage.noCoinsNetwork')}
              </div>
            ) : (
              blockchain?.coins.map((item) => {
                const row = assetWallet?.coins.find((c) => c.coin === item.name)
                const selected = item.name === useCoin
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => {
                      setUseCoin(item.name)
                      setCoinPair(COINTOPAIR[item.name as keyof typeof COINTOPAIR] || coinPair)
                      void router.replace(
                        {
                          pathname: '/wallets/assets/token',
                          query: { chain: chainId, coin: item.name },
                        },
                        undefined,
                        { shallow: true }
                      )
                    }}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-3 py-3 text-left transition-colors hover:bg-muted/50',
                      selected && 'bg-muted'
                    )}
                  >
                    <div className="flex items-center gap-3">
                      {item.icon ? (
                        <Image
                          src={item.icon}
                          width={36}
                          height={36}
                          alt=""
                          className="h-9 w-9 rounded-full"
                        />
                      ) : null}
                      <span className="font-medium">{item.name}</span>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">
                        <SensitiveValue
                          kind="amount"
                          value={FormatCryptoDisplay(row?.balance ?? 0, { decimals: 2 })}
                          prefix={assetWallet?.currencySymbol || ''}
                        />
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {amount(
                          FormatCryptoDisplay(row?.number ?? 0, {
                            decimals: item.displayDecimals,
                            coin: item.name,
                          })
                        )}{' '}
                        {item.name}
                      </p>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">{t('wallets.assets.tokenPage.recentTx')}</h2>
          <p className="text-sm text-muted-foreground">
            {t('wallets.assets.tokenPage.recentTxDesc')}
            {loading ? <Loader2 className="ml-2 inline h-3.5 w-3.5 animate-spin" /> : null}
          </p>
        </div>
        {assetWallet?.address && chainId && storeId ? (
          <TransactionDataGrid
            source="none"
            chain={chainId}
            storeId={storeId}
            network={network}
            address={String(assetWallet.address)}
          />
        ) : (
          <div className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
            {t('wallets.assets.tokenPage.noAddress')}
          </div>
        )}
      </div>
    </PageShell>
  )
}

export default AssetsToken
