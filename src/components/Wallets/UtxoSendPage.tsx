import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Image, { StaticImageData } from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { CheckCircle2, Eye } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumericInput } from '@/components/ui/numeric-input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
  useWalletPresistStore,
} from '@/lib/store'
import { CHAINS, COINS } from '@/packages/constants/blockchain'
import { OmitMiddleString } from '@/utils/strings'
import { PAYOUT_STATUS } from '@/packages/constants'
import {
  BigAdd,
  BigDiv,
  BigGt,
  BigGte,
  BigIsPositive,
  BigMul,
  BigSub,
  FormatCryptoAmount,
  parseNumericInputOr,
  toNumericInputValue,
} from '@/utils/number'
import { resolvePayoutSendAmount } from '@/utils/payout-send'
import { GetImgSrcByCrypto } from '@/utils/qrcode'
import { FindChainNamesByChains } from '@/utils/web3'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'
import { AddressBookRowType, CoinBalanceType, UtxoFeeType } from '@/utils/types'
import { LoadingBlock } from '@/components/Common/LoadingBlock'

/** Conservative P2WPKH 2-in/2-out vsize; real fee is computed on the server. */
const fee_byte_length = 220

const DEFAULT_UTXO_FEES: UtxoFeeType = {
  fastest: 20,
  halfHour: 15,
  hour: 10,
  economy: 5,
  minimum: 1,
}

function toPositiveFee(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

type Props = {
  chainId: CHAINS
  chainSvg: StaticImageData | string
  getBlockchainTxUrl: (isMainnet: boolean, hash: string) => string
  feeRateUnit: string // e.g. "satoshi" or "litoshi"
  feeAdornment: string // e.g. "sat/vB", "lit/vB"
  doneHref: string
}

const UtxoSendPage = ({
  chainId,
  chainSvg,
  getBlockchainTxUrl,
  feeRateUnit,
  feeAdornment,
  doneHref,
}: Props) => {
  const { t } = useTranslation()
  const router = useRouter()
  const { payoutId } = router.query

  const [mainCoin, setMainCoin] = useState<COINS>()
  const [alignment, setAlignment] = useState<
    'fastest' | 'halfHour' | 'hour' | 'economy' | 'minimum'
  >('fastest')
  const [feeObj, setFeeObj] = useState<UtxoFeeType>()
  const [addressBookrows, setAddressBookrows] = useState<AddressBookRowType[]>([])

  const [page, setPage] = useState<number>(1)
  const [fromAddress, setFromAddress] = useState<string>('')
  const [balance, setBalance] = useState<CoinBalanceType>({})
  const [destinationAddress, setDestinationAddress] = useState<string>('')
  const [amount, setAmount] = useState<string>('')
  const [feeRate, setFeeRate] = useState<string>('')

  const [networkFee, setNetworkFee] = useState<string>('0')
  const [blockExplorerLink, setBlockExplorerLink] = useState<string>('')
  const [coin, setCoin] = useState<COINS>()

  const [amountRed, setAmountRed] = useState<boolean>(false)

  const [isDisableDestinationAddress, setIsDisableDestinationAddress] = useState<boolean>(false)
  const [isDisableAmount, setIsDisableAmount] = useState<boolean>(false)
  const [isDisableCoin, setIsDisableCoin] = useState<boolean>(false)
  const [loading, setLoading] = useState(true)

  const { network, userId } = useUserPresistStore(
    useShallow((state) => ({
      network: state.network,
      userId: state.userId,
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

  const handleChangeFees = (value: string) => {
    if (!value) return
    const key = value as keyof UtxoFeeType
    const next = toPositiveFee(feeObj?.[key], DEFAULT_UTXO_FEES[key])
    if (!next) {
      setSnackSeverity('error')
      setSnackMessage(t('wallets.chain.utxoSendPage.snack.feeUnavailable'))
      setSnackOpen(true)
      return
    }
    setFeeRate(toNumericInputValue(next))
    setAlignment(key)
  }

  const getBalance = async (storeId: number, network: string) => {
    try {
      setLoading(true)
      if (!storeId) {
        setFromAddress('')
        setBalance({})
        return
      }

      const response: any = await axios.get(Http.find_asset_balance, {
        params: {
          chain_id: chainId,
          store_id: storeId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })
      if (response.result) {
        setFromAddress(response.data.address)
        setBalance(response.data.balance)
        const nextMain = response.data.mainCoin?.name as COINS | undefined
        if (nextMain) {
          setMainCoin(nextMain)
          setCoin((prev) => prev || nextMain)
        }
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

  const getFeeRate = async (network: string) => {
    try {
      const response: any = await axios.get(Http.find_fee_rate, {
        params: { chain_id: chainId, network: network === 'mainnet' ? 1 : 2 },
      })
      if (response.result && response.data) {
        const next: UtxoFeeType = {
          fastest: toPositiveFee(response.data.fastest, DEFAULT_UTXO_FEES.fastest),
          halfHour: toPositiveFee(response.data.halfHour, DEFAULT_UTXO_FEES.halfHour),
          hour: toPositiveFee(response.data.hour, DEFAULT_UTXO_FEES.hour),
          economy: toPositiveFee(response.data.economy, DEFAULT_UTXO_FEES.economy),
          minimum: toPositiveFee(response.data.minimum, DEFAULT_UTXO_FEES.minimum),
        }
        setFeeObj(next)
        setFeeRate(toNumericInputValue(next.fastest))
        return
      }
      setFeeObj(DEFAULT_UTXO_FEES)
      setFeeRate(toNumericInputValue(DEFAULT_UTXO_FEES.fastest))
    } catch (e) {
      setFeeObj(DEFAULT_UTXO_FEES)
      setFeeRate(toNumericInputValue(DEFAULT_UTXO_FEES.fastest))
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e) || t('wallets.chain.utxoSendPage.snack.feeDefaults'))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const getAddressBook = async (storeIdValue: number, networkValue: string) => {
    if (!storeIdValue) {
      setAddressBookrows([])
      return
    }
    try {
      const response: any = await axios.get(Http.find_address_book, {
        params: {
          store_id: storeIdValue,
          chain_id: chainId,
          network: networkValue === 'mainnet' ? 1 : 2,
        },
      })
      if (response.result) {
        const rows: AddressBookRowType[] = (response.data ?? []).map((item: any) => ({
          id: item.id,
          chainId: item.chainId,
          isMainnet: item.network === 1,
          name: item.name,
          address: item.address,
        }))

        setAddressBookrows(rows)
      } else {
        setAddressBookrows([])
      }
    } catch (e) {
      console.error(e)
      setAddressBookrows([])
    }
  }

  const getPayoutInfo = async (id: number) => {
    try {
      const response: any = await axios.get(Http.find_payout_by_id, { params: { id } })

      if (response.result) {
        setDestinationAddress(response.data.address)
        if (response.data.crypto) {
          setCoin(response.data.crypto as COINS)
          setIsDisableCoin(true)
        }
        setIsDisableDestinationAddress(true)
        setIsDisableAmount(true)

        const resolved = await resolvePayoutSendAmount(response.data, {
          chainId,
          network: network === 'mainnet' ? 1 : 2,
        })
        if (!resolved.ok) {
          setSnackSeverity('error')
          setSnackMessage(resolved.message)
          setSnackOpen(true)
          return
        }
        setAmount(resolved.amount)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const checkAddress = async (): Promise<boolean> => {
    if (destinationAddress === fromAddress) return false
    if (!destinationAddress || destinationAddress === '') return false

    try {
      const response: any = await axios.get(Http.checkout_chain_address, {
        params: {
          chain_id: chainId,
          address: destinationAddress,
          network: network === 'mainnet' ? 1 : 2,
        },
      })
      return response.result
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
      return false
    }
  }

  const checkAmount = (): boolean =>
    !!(
      coin &&
      amount &&
      networkFee &&
      BigIsPositive(amount) &&
      BigGte(balance[String(coin)], BigAdd(amount, networkFee))
    )

  const checkFeeRate = (): boolean => parseNumericInputOr(feeRate, 0) > 0

  const onClickSignTransaction = async () => {
    if (!coin) {
      setSnackSeverity('error')
      setSnackMessage(t('wallets.chain.utxoSendPage.snack.selectCoin'))
      setSnackOpen(true)
      return
    }
    if (!(await checkAddress())) {
      setSnackSeverity('error')
      setSnackMessage(t('wallets.chain.utxoSendPage.snack.invalidDestination'))
      setSnackOpen(true)
      return
    }
    if (!checkAmount()) {
      setSnackSeverity('error')
      setSnackMessage(t('wallets.chain.sendPage.snack.insufficientBalance'))
      setSnackOpen(true)
      return
    }
    if (!checkFeeRate()) {
      setSnackSeverity('error')
      setSnackMessage(t('wallets.chain.utxoSendPage.snack.invalidFeeRate'))
      setSnackOpen(true)
      return
    }

    if (coin === mainCoin) {
      if (
        !networkFee ||
        !amount ||
        BigGt(BigAdd(networkFee || '0', amount), balance[String(mainCoin)])
      ) {
        setSnackSeverity('error')
        setSnackMessage(t('wallets.chain.utxoSendPage.snack.insufficientGas'))
        setSnackOpen(true)
        return
      }
    } else {
      if (!networkFee || !amount || BigGt(networkFee, balance[String(mainCoin)])) {
        setSnackSeverity('error')
        setSnackMessage(t('wallets.chain.utxoSendPage.snack.insufficientGas'))
        setSnackOpen(true)
        return
      }
    }

    if (networkFee && BigIsPositive(networkFee)) setPage(2)
  }

  const onClickSignAndPay = async () => {
    try {
      const { promptAccountPassword, promptWalletPasswordIfNeeded } = await import(
        '@/utils/wallet-password'
      )
      const accountPassword = await promptAccountPassword(
        t('wallets.chain.utxoSendPage.snack.accountPasswordSend')
      )
      if (accountPassword === null) return
      const walletPassword = await promptWalletPasswordIfNeeded(walletId)
      if (walletPassword === null) return

      const response: any = await axios.post(Http.send_transaction, {
        account_password: accountPassword,
        wallet_password: walletPassword,
        chain_id: chainId,
        from_address: fromAddress,
        to_address: destinationAddress,
        network: network === 'mainnet' ? 1 : 2,
        wallet_id: walletId,
        user_id: userId,
        value: amount,
        coin,
        fee_rate: parseNumericInputOr(feeRate, 0),
      })

      if (response.result) {
        if (payoutId) {
          const update_payout_resp: any = await axios.put(Http.update_payout_by_id, {
            id: payoutId,
            tx: response.data.hash,
            crypto_amount: amount,
            payout_status: PAYOUT_STATUS.Completed,
            account_password: accountPassword,
          })

          if (!update_payout_resp.result) {
            setSnackSeverity('error')
            setSnackMessage(t('wallets.chain.sendPage.snack.payoutUpdateFailed'))
            setSnackOpen(true)
            return
          }
        }

        setSnackSeverity('success')
        setSnackMessage(t('wallets.chain.utxoSendPage.snack.createdSuccess'))
        setSnackOpen(true)
        setBlockExplorerLink(getBlockchainTxUrl(network === 'mainnet', response.data.hash))
        setPage(3)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  useEffect(() => {
    const rate = parseNumericInputOr(feeRate, 0)
    if (rate > 0) {
      setNetworkFee(
        FormatCryptoAmount(
          BigDiv(BigMul(String(fee_byte_length), String(rate)), '100000000'),
          8
        )
      )
    } else {
      setNetworkFee('0')
    }
  }, [feeRate])

  useEffect(() => {
    if (!payoutId) return
    getPayoutInfo(Number(payoutId))
  }, [payoutId])

  useEffect(() => {
    getBalance(storeId, network)
  }, [storeId, network])

  useEffect(() => {
    getFeeRate(network)
  }, [network])

  useEffect(() => {
    getAddressBook(storeId, network)
  }, [storeId, network, chainId])

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 pb-16">
      <div className="flex items-center justify-center gap-2 py-8">
        <Image src={chainSvg} alt="chain" width={44} height={44} className="h-11 w-11" />
        <h1 className="text-2xl font-semibold">
          {t('wallets.chain.utxoSendPage.title', {
            chain: FindChainNamesByChains(chainId),
            network: t(
              network === 'mainnet'
                ? 'wallets.chain.utxoSendPage.mainnet'
                : 'wallets.chain.utxoSendPage.testnet'
            ),
          })}
        </h1>
      </div>

      <div className="w-full">
        {loading && page === 1 ? (
          <LoadingBlock label={t('wallets.chain.utxoSendPage.loading')} />
        ) : null}
        {!loading && page === 1 && (
          <div className="space-y-6">
            <div className="space-y-2">
              <Label>{t('wallets.chain.utxoSendPage.fromAddress')}</Label>
              <Input value={fromAddress} disabled className="font-mono" />
            </div>

            <div className="space-y-2">
              <Label>{t('wallets.chain.utxoSendPage.destinationAddress')}</Label>
              <Input
                value={destinationAddress}
                onChange={(e) => setDestinationAddress(e.target.value)}
                disabled={isDisableDestinationAddress}
                className="font-mono"
              />
            </div>

            {addressBookrows.length > 0 && (
              <div className="space-y-2">
                <Label>{t('wallets.chain.utxoSendPage.addressBooks')}</Label>
                <div className="flex flex-wrap gap-2">
                  {addressBookrows.map((item, index) => (
                    <Badge
                      key={index}
                      variant="outline"
                      className="cursor-pointer py-1.5 font-mono hover:bg-accent"
                      onClick={() => setDestinationAddress(item.address)}
                    >
                      {OmitMiddleString(item.address)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label>
                {t('wallets.chain.sendPage.asset')}
                {isDisableCoin ? t('wallets.chain.sendPage.assetLocked') : ''}
              </Label>
              <div className="flex flex-wrap gap-2">
                {Object.entries(balance)
                  .filter(([token]) => !isDisableCoin || token === coin)
                  .map(([token, amt], balanceIndex) => (
                  <Badge
                    key={balanceIndex}
                    variant={token === coin ? 'default' : 'outline'}
                    className={cn(
                      'gap-1.5 py-1.5',
                      isDisableCoin ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'
                    )}
                    onClick={() => {
                      if (isDisableCoin) return
                      setCoin(token as COINS)
                    }}
                  >
                    <Image
                      src={GetImgSrcByCrypto(token as COINS)}
                      alt="logo"
                      width={16}
                      height={16}
                      className="h-4 w-4"
                    />
                    {String(amt)} {token}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t('wallets.chain.sendPage.amount')}</Label>
              <NumericInput
                value={amount}
                onValueChange={(next) => {
                  setAmount(next)
                  setAmountRed(BigGt(next, balance[String(coin)]))
                }}
                disabled={isDisableAmount}
              />
              {balance[String(coin)] && (
                <p
                  className={cn('font-bold', amountRed ? 'text-red-500' : 'text-muted-foreground')}
                >
                  {t('wallets.chain.utxoSendPage.availableBalance', {
                    balance: balance[String(coin)],
                    coin: mainCoin,
                  })}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label>{t('wallets.chain.utxoSendPage.feeRatePerByte', { unit: feeRateUnit })}</Label>
              <NumericInput
                className="w-[220px]"
                value={feeRate}
                onValueChange={setFeeRate}
                maxDecimals={8}
              />
              <p className="text-sm text-muted-foreground">
                {t('wallets.chain.utxoSendPage.networkFeeInline', {
                  fee: networkFee || '0',
                })}
              </p>
            </div>

            <div className="space-y-2">
              <Label>{t('wallets.chain.utxoSendPage.selectFeeRate')}</Label>
              <ToggleGroup
                type="single"
                value={alignment}
                onValueChange={handleChangeFees}
                className="flex-wrap justify-start"
              >
                <ToggleGroupItem value="fastest">
                  {t('wallets.chain.utxoSendPage.feeFastest')}
                </ToggleGroupItem>
                <ToggleGroupItem value="halfHour">
                  {t('wallets.chain.utxoSendPage.feeHalfHour')}
                </ToggleGroupItem>
                <ToggleGroupItem value="hour">{t('wallets.chain.utxoSendPage.feeHour')}</ToggleGroupItem>
                <ToggleGroupItem value="economy">
                  {t('wallets.chain.utxoSendPage.feeEconomy')}
                </ToggleGroupItem>
                <ToggleGroupItem value="minimum">
                  {t('wallets.chain.utxoSendPage.feeMinimum')}
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <Button size="lg" className="mt-4" onClick={onClickSignTransaction}>
              {t('wallets.chain.utxoSendPage.signTransaction')}
            </Button>
          </div>
        )}

        {page === 2 && (
          <div className="space-y-4">
            <Row label={t('wallets.chain.utxoSendPage.sendTo')} value={OmitMiddleString(destinationAddress)} />
            <Row label={t('wallets.chain.utxoSendPage.spendAmount')} value={amount} suffix={coin} />
            <Row
              label={t('wallets.chain.utxoSendPage.networkFeeRate')}
              value={String(feeRate)}
              suffix={feeAdornment}
            />
            <Row
              label={t('wallets.chain.sendPage.networkFee')}
              value={String(networkFee)}
              suffix={mainCoin}
            />
            <Row
              label={t('wallets.chain.utxoSendPage.inputOne')}
              value={OmitMiddleString(fromAddress)}
              secondaryValue={balance[String(coin)]}
              secondarySuffix={mainCoin}
            />
            <Row
              label={t('wallets.chain.utxoSendPage.outputOne')}
              value={OmitMiddleString(destinationAddress)}
              secondaryValue={amount}
              secondarySuffix={mainCoin}
            />
            <Row
              label={t('wallets.chain.utxoSendPage.outputTwo')}
              value={OmitMiddleString(fromAddress)}
              secondaryValue={FormatCryptoAmount(
                BigSub(balance[String(coin)], BigAdd(amount, networkFee)),
                8
              )}
              secondarySuffix={mainCoin}
            />

            <div className="flex justify-end gap-2 pt-6">
              <Button variant="destructive" onClick={() => setPage(1)}>
                {t('wallets.chain.utxoSendPage.reject')}
              </Button>
              <Button className="bg-emerald-600 hover:bg-emerald-500" onClick={onClickSignAndPay}>
                {t('wallets.chain.utxoSendPage.signAndPay')}
              </Button>
            </div>
          </div>
        )}

        {page === 3 && (
          <div className="mt-10 text-center">
            <CheckCircle2 className="mx-auto h-20 w-20 text-emerald-500" />
            <p className="mt-4 text-xl font-bold">{t('wallets.chain.sendPage.paymentSent')}</p>
            <p className="mt-2 text-muted-foreground">{t('wallets.chain.utxoSendPage.txSentDesc')}</p>
            <Link
              href={blockExplorerLink}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center justify-center gap-1.5 text-primary hover:underline"
            >
              <Eye className="h-4 w-4" /> {t('wallets.chain.utxoSendPage.viewExplorer')}
            </Link>
            <div className="mt-10">
              <Button
                size="lg"
                className="w-full max-w-md"
                onClick={() => (window.location.href = doneHref)}
              >
                {t('wallets.chain.sendPage.done')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Row({
  label,
  value,
  suffix,
  secondaryValue,
  secondarySuffix,
}: {
  label: string
  value: string
  suffix?: string
  secondaryValue?: string
  secondarySuffix?: string
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
      <span className="text-muted-foreground">{label}</span>
      <div className="flex gap-2">
        <div className="relative">
          <Input value={value} disabled className="w-[220px] pr-14 font-mono text-sm" />
          {suffix && (
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
              {suffix}
            </span>
          )}
        </div>
        {secondaryValue && (
          <div className="relative">
            <Input value={secondaryValue} disabled className="w-[160px] pr-14 font-mono text-sm" />
            {secondarySuffix && (
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                {secondarySuffix}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default UtxoSendPage
