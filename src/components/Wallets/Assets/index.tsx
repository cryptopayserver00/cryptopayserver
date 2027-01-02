import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Image from 'next/image'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  Layers,
  Loader2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PageHeader, PageShell } from '@/components/Layout/PageHeader'
import TransactionDataGrid from '@/components/DataList/TransactionDataGrid'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { useWalletReceiveOnly } from '@/hooks/useWalletReceiveOnly'
import { ReceiveOnlyHint } from '@/components/Wallet/ReceiveOnlyHint'
import { SensitiveValue } from '@/components/Common/SensitiveValue'
import NftsPanel from '@/components/Wallets/Assets/NftsPanel'
import DefiPanel from '@/components/Wallets/Assets/DefiPanel'
import SpendingCapsPanel from '@/components/Wallets/Assets/SpendingCapsPanel'

import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
  useWalletPresistStore,
} from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import {
  BLOCKCHAIN,
  BLOCKCHAINNAMES,
  CHAINNAMES,
  CHAINS,
  COINS,
} from '@/packages/constants/blockchain'
import { FindChainIdsByChainNames, GetBlockchainAddressUrlByChainIds } from '@/utils/web3'
import { WALLET_ITEM_LIVE, WALLET_ITEM_TYPE } from '@/packages/constants'
import { FormatCryptoDisplay } from '@/utils/number'
import { GetImgSrcByChain } from '@/utils/qrcode'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'
import { AssetWalletType } from '@/utils/types'
import { useHideSensitiveInfo } from '@/hooks/useHideSensitiveInfo'

function ComingSoonPanel({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-16 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted">
        <Layers className="h-5 w-5 text-muted-foreground" />
      </div>
      <p className="font-medium">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
    </div>
  )
}

function getSendPath(chainId: number): string | null {
  switch (chainId) {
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
      return `/wallets/send?chainId=${chainId}`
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

export default function MyAssets() {
  const { t } = useTranslation()
  const { receiveOnly } = useWalletReceiveOnly()
  const [assetWallet, setAssetWallet] = useState<AssetWalletType>()
  const [chainName, setChainName] = useState<CHAINNAMES>(CHAINNAMES.BITCOIN)
  const [alignment, setAlignment] = useState<string>(WALLET_ITEM_TYPE.TOKENS)
  const [blockchain, setBlockchain] = useState<BLOCKCHAIN>()
  const [selectCoin, setSelectCoin] = useState<COINS>()
  const [loading, setLoading] = useState(true)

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

  const chainOptions = useMemo(
    () =>
      BLOCKCHAINNAMES.filter((item) =>
        network === 'mainnet' ? item.isMainnet : !item.isMainnet
      ),
    [network]
  )

  const getAssetWallet = async (
    net: CHAINNAMES,
    wid: number,
    sid: number,
    netMode: string
  ) => {
    try {
      setLoading(true)
      if (!wid || !sid) {
        setAssetWallet(undefined)
        return
      }

      const response: any = await axios.get(Http.find_wallet_balance_by_network, {
        params: {
          wallet_id: wid,
          store_id: sid,
          chain_id: FindChainIdsByChainNames(net),
          network: netMode === 'mainnet' ? 1 : 2,
        },
      })
      if (response.result) {
        setAssetWallet(response.data)
      } else {
        setAssetWallet(undefined)
        if (response.message) {
          setSnackSeverity('error')
          setSnackMessage(response.message)
          setSnackOpen(true)
        }
      }
    } catch (e) {
      setAssetWallet(undefined)
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const targetBlockchain = chainOptions.find((item) => item.name === chainName)
    setBlockchain(targetBlockchain)
    setSelectCoin((prev) => {
      if (prev && targetBlockchain?.coins.some((c) => c.name === prev)) return prev
      return targetBlockchain?.coins[0]?.name
    })
    void getAssetWallet(chainName, walletId, storeId, network)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chainName, walletId, storeId, network, chainOptions])

  const onClickSend = () => {
    if (receiveOnly) {
      setSnackSeverity('error')
      setSnackMessage(t('wallets.receiveOnly.hint'))
      setSnackOpen(true)
      return
    }
    const chainId = FindChainIdsByChainNames(chainName)
    const path = getSendPath(chainId)
    if (!path) {
      setSnackSeverity('error')
      setSnackMessage('Send is not available for this chain yet')
      setSnackOpen(true)
      return
    }
    window.location.href = path
  }

  const onClickReceive = () => {
    const chainId = FindChainIdsByChainNames(chainName)
    window.location.href = `/wallets/receive?chainId=${chainId}&storeId=${storeId}&network=${network}`
  }

  const handleCopyAddress = async () => {
    if (!assetWallet?.address) return
    await navigator.clipboard.writeText(String(assetWallet.address))
    setSnackMessage(t('wallets.assets.addressCopied'))
    setSnackSeverity('success')
    setSnackOpen(true)
  }

  const tabLabel = (val: string) => {
    const key = `wallets.assets.tabs.${val}`
    const translated = t(key)
    return translated === key ? val : translated
  }

  const selectedCoinData = assetWallet?.coins.find((c) => c.coin === selectCoin)
  const selectedCoinMeta = blockchain?.coins.find((c) => c.name === selectCoin)
  const changeNum = Number(selectedCoinData?.twentyFourHChange || 0)

  if (!walletId || !storeId) {
    return (
      <PageShell>
        <PageHeader
          title={t('wallets.assets.title')}
          description={t('wallets.assets.descriptionEmpty')}
        />
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-start gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />
              <div>
                <p className="font-medium">{t('wallets.assets.noActiveWallet')}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t('wallets.assets.noActiveWalletDesc')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/wallet/create">{t('wallets.assets.createWallet')}</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/wallets/manage">{t('wallets.assets.walletManagement')}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </PageShell>
    )
  }

  return (
    <PageShell className="max-w-7xl">
      {receiveOnly ? <ReceiveOnlyHint className="mb-4" /> : null}
      <PageHeader
        title={t('wallets.assets.title')}
        description={t('wallets.assets.description')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={chainName} onValueChange={(val) => setChainName(val as CHAINNAMES)}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder={t('wallets.assets.selectNetwork')} />
              </SelectTrigger>
              <SelectContent>
                {chainOptions.map((item) => (
                  <SelectItem value={item.name} key={item.name}>
                    <div className="flex items-center gap-2">
                      <Image
                        src={GetImgSrcByChain(FindChainIdsByChainNames(item.name))}
                        alt=""
                        width={18}
                        height={18}
                        className="h-[18px] w-[18px] rounded-full"
                      />
                      <span>{item.name}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" asChild>
              <Link href="/wallets/manage/wallet" className="gap-1.5">
                <Wallet className="h-4 w-4" />
                {assetWallet?.walletName || t('wallets.assets.walletFallback')}
              </Link>
            </Button>
          </div>
        }
      />

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('wallets.assets.totalOn', { chain: chainName })}
            </p>
            {loading && !assetWallet ? (
              <div className="mt-2 flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">{t('wallets.assets.loadingBalances')}</span>
              </div>
            ) : (
              <p className="mt-1 text-3xl font-semibold tracking-tight">
                <SensitiveValue
                  kind="amount"
                  value={FormatCryptoDisplay(assetWallet?.totalBalance ?? 0, { decimals: 2 })}
                  prefix={assetWallet?.currencySymbol || ''}
                  className="text-inherit"
                />
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {assetWallet?.address ? (
              <Button variant="outline" size="sm" onClick={() => void handleCopyAddress()} className="gap-2">
                <span className="font-mono text-xs">{address(String(assetWallet.address))}</span>
                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
            ) : null}
            <Button size="sm" onClick={onClickSend} className="gap-1.5" disabled={receiveOnly}>
              <ArrowUpRight className="h-4 w-4" />
              {t('wallets.assets.send')}
            </Button>
            <Button size="sm" variant="secondary" onClick={onClickReceive} className="gap-1.5">
              <ArrowDownLeft className="h-4 w-4" />
              {t('wallets.assets.receive')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Tabs value={alignment} onValueChange={setAlignment} className="w-full">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-xl bg-muted p-1">
          {Object.values(WALLET_ITEM_TYPE).map((val) => {
            const isLive = (WALLET_ITEM_LIVE as readonly string[]).includes(val)
            return (
              <TabsTrigger key={val} value={val} className="gap-1.5 capitalize">
                {tabLabel(val)}
                {!isLive ? (
                  <span className="rounded bg-background/80 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    {t('wallets.assets.soon')}
                  </span>
                ) : null}
              </TabsTrigger>
            )
          })}
        </TabsList>
      </Tabs>

      {loading && !assetWallet ? (
        <LoadingBlock label={t('wallets.assets.loadingAssets')} />
      ) : null}

      {alignment === WALLET_ITEM_TYPE.TOKENS ? (
        <div
          className={cn(
            'grid grid-cols-1 gap-8 lg:grid-cols-12',
            loading ? 'opacity-60 pointer-events-none' : ''
          )}
        >
          <div className="space-y-2 lg:col-span-5">
            {(blockchain?.coins ?? []).length === 0 ? (
              <ComingSoonPanel
                title={t('wallets.assets.noCoinsNetwork')}
                description={t('wallets.assets.enableCoinsHint')}
              />
            ) : (
              blockchain?.coins.map((coin) => {
                const coinWallet = assetWallet?.coins.find((f) => f.coin === coin.name)
                const coinChange = Number(coinWallet?.twentyFourHChange || 0)
                const isSelected = selectCoin === coin.name

                return (
                  <button
                    key={coin.name}
                    type="button"
                    onClick={() => setSelectCoin(coin.name)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition-colors',
                      isSelected
                        ? 'border-primary/40 bg-primary/5'
                        : 'border-transparent hover:border-border hover:bg-muted/40'
                    )}
                  >
                    <div className="flex items-center gap-3">
                      {coin.icon ? (
                        <Image
                          src={coin.icon}
                          width={36}
                          height={36}
                          alt=""
                          className="h-9 w-9 rounded-full"
                        />
                      ) : null}
                      <div>
                        <p className="font-semibold leading-none">{coin.name}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {amount(
                            coinWallet
                              ? FormatCryptoDisplay(coinWallet.number, {
                                  decimals: coin.displayDecimals,
                                  coin: coin.name,
                                })
                              : '0'
                          )}{' '}
                          {coin.name}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="font-semibold">
                        <SensitiveValue
                          kind="amount"
                          value={FormatCryptoDisplay(coinWallet?.balance || 0, { decimals: 2 })}
                          prefix={assetWallet?.currencySymbol || ''}
                        />
                      </p>
                      <div
                        className={cn(
                          'mt-0.5 flex items-center justify-end text-xs font-medium',
                          coinChange >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        )}
                      >
                        {coinChange >= 0 ? (
                          <TrendingUp className="mr-0.5 h-3 w-3" />
                        ) : (
                          <TrendingDown className="mr-0.5 h-3 w-3" />
                        )}
                        {FormatCryptoDisplay(coinChange, { decimals: 2 })}%
                      </div>
                    </div>
                  </button>
                )
              })
            )}
          </div>

          <div className="space-y-5 lg:col-span-7 lg:border-l lg:pl-8">
            {selectedCoinMeta ? (
              <>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-center gap-4">
                    {selectedCoinMeta.icon ? (
                      <Image
                        src={selectedCoinMeta.icon}
                        alt=""
                        width={56}
                        height={56}
                        className="h-14 w-14 rounded-full"
                      />
                    ) : null}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-semibold">{selectedCoinMeta.name}</h2>
                        {selectedCoinMeta.isMainCoin ? (
                          <Badge>{t('wallets.assets.mainCoin')}</Badge>
                        ) : null}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="text-lg font-medium">
                          {assetWallet?.currencySymbol}
                          {selectedCoinData?.price || '0.00'}
                        </span>
                        <Badge
                          variant="outline"
                          className={cn(
                            'gap-1',
                            changeNum >= 0
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600'
                              : 'border-rose-500/30 bg-rose-500/10 text-rose-600'
                          )}
                        >
                          {changeNum >= 0 ? (
                            <TrendingUp className="h-3 w-3" />
                          ) : (
                            <TrendingDown className="h-3 w-3" />
                          )}
                          {FormatCryptoDisplay(changeNum, { decimals: 2 })}%
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    {blockchain?.websiteUrl ? (
                      <Button variant="ghost" size="icon" asChild>
                        <a
                          href={blockchain.websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={t('wallets.assets.website')}
                        >
                          <Globe className="h-4 w-4" />
                        </a>
                      </Button>
                    ) : null}
                    {blockchain?.explorerUrl ? (
                      <Button variant="ghost" size="icon" asChild>
                        <a
                          href={blockchain.explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={t('wallets.assets.explorer')}
                        >
                          <Compass className="h-4 w-4" />
                        </a>
                      </Button>
                    ) : null}
                    {selectedCoinMeta.contractAddress ? (
                      <Button variant="ghost" size="icon" asChild>
                        <a
                          href={GetBlockchainAddressUrlByChainIds(
                            Boolean(blockchain?.isMainnet),
                            assetWallet?.chainId as CHAINS,
                            String(selectedCoinMeta.contractAddress)
                          )}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={t('wallets.assets.contract')}
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </Button>
                    ) : null}
                    <Button variant="ghost" size="icon" asChild>
                      <Link
                        href={`/wallets/assets/token?chain=${assetWallet?.chainId}&coin=${selectCoin}`}
                        aria-label={t('wallets.assets.tokenDetails')}
                      >
                        <Eye className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>

                <Card>
                  <CardContent className="pt-6">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t('wallets.assets.yourBalance')}
                    </p>
                    <p className="mt-2 text-3xl font-semibold">
                      <SensitiveValue
                        kind="amount"
                        value={FormatCryptoDisplay(selectedCoinData?.balance || 0, { decimals: 2 })}
                        prefix={assetWallet?.currencySymbol || ''}
                        className="text-inherit"
                      />
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {amount(
                        FormatCryptoDisplay(selectedCoinData?.number ?? 0, {
                          decimals: selectedCoinMeta.displayDecimals || 4,
                          coin: selectedCoinMeta.name,
                        })
                      )}{' '}
                      {selectCoin}
                    </p>
                  </CardContent>
                </Card>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Button className="h-16 flex-col gap-1" onClick={onClickSend} disabled={receiveOnly}>
                    <ArrowUpRight className="h-4 w-4" />
                    <span className="text-xs">{t('wallets.assets.send')}</span>
                  </Button>
                  <Button className="h-16 flex-col gap-1" variant="secondary" onClick={onClickReceive}>
                    <ArrowDownLeft className="h-4 w-4" />
                    <span className="text-xs">{t('wallets.assets.receive')}</span>
                  </Button>
                  <Button className="h-16 flex-col gap-1" variant="outline" asChild>
                    <Link href={`/wallets/assets/token?chain=${assetWallet?.chainId}&coin=${selectCoin}`}>
                      <Eye className="h-4 w-4" />
                      <span className="text-xs">{t('wallets.assets.details')}</span>
                    </Link>
                  </Button>
                  <Button className="h-16 flex-col gap-1" variant="outline" asChild>
                    <Link href="/payments/transactions">
                      <Layers className="h-4 w-4" />
                      <span className="text-xs">{t('wallets.assets.allTxs')}</span>
                    </Link>
                  </Button>
                </div>

                <p className="text-xs text-muted-foreground">{t('wallets.assets.actionsHint')}</p>
              </>
            ) : (
              <ComingSoonPanel
                title={t('wallets.assets.selectToken')}
                description={t('wallets.assets.selectTokenHint')}
              />
            )}
          </div>
        </div>
      ) : null}

      {alignment === WALLET_ITEM_TYPE.TRANSACTIONS ? (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">{t('wallets.assets.transactionsTitle')}</h2>
            <p className="text-sm text-muted-foreground">
              {t('wallets.assets.transactionsDesc', { chain: chainName })}
            </p>
          </div>
          {assetWallet?.address && assetWallet?.chainId ? (
            <TransactionDataGrid
              source="none"
              chain={assetWallet.chainId as CHAINS}
              storeId={storeId}
              network={network}
              address={String(assetWallet.address)}
            />
          ) : (
            <ComingSoonPanel
              title={t('wallets.assets.noAddressNetwork')}
              description={t('wallets.assets.noAddressYet')}
            />
          )}
        </div>
      ) : null}

      {alignment === WALLET_ITEM_TYPE.NFTS ? (
        assetWallet?.address && assetWallet?.chainId ? (
          <NftsPanel
            walletId={walletId}
            storeId={storeId}
            chainId={Number(assetWallet.chainId)}
            network={network}
            chainName={chainName}
          />
        ) : (
          <ComingSoonPanel
            title={t('wallets.assets.noAddressNetwork')}
            description={t('wallets.assets.noAddressYet')}
          />
        )
      ) : null}

      {alignment === WALLET_ITEM_TYPE.DEFI ? (
        assetWallet?.address && assetWallet?.chainId ? (
          <DefiPanel
            walletId={walletId}
            storeId={storeId}
            chainId={Number(assetWallet.chainId)}
            network={network}
            chainName={chainName}
          />
        ) : (
          <ComingSoonPanel
            title={t('wallets.assets.noAddressNetwork')}
            description={t('wallets.assets.noAddressYet')}
          />
        )
      ) : null}

      {alignment === WALLET_ITEM_TYPE.SPENDINGCAPS ? (
        assetWallet?.address && assetWallet?.chainId ? (
          <SpendingCapsPanel
            walletId={walletId}
            storeId={storeId}
            chainId={Number(assetWallet.chainId)}
            network={network}
            chainName={chainName}
          />
        ) : (
          <ComingSoonPanel
            title={t('wallets.assets.noAddressNetwork')}
            description={t('wallets.assets.noAddressYet')}
          />
        )
      ) : null}
    </PageShell>
  )
}
