import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import Image from 'next/image'
import Link from 'next/link'
import { CheckCircle2, Eye } from 'lucide-react'

import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
  useWalletPresistStore,
} from '@/lib/store'
import { CHAINS, COINS } from '@/packages/constants/blockchain'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import {
  BigAdd,
  BigGt,
  BigGte,
  BigIsPositive,
  FormatCryptoAmount,
} from '@/utils/number'
import { OmitMiddleString } from '@/utils/strings'
import { GetBlockchainTxUrl } from '@/utils/chain/tron'
import { PAYOUT_STATUS } from '@/packages/constants'
import { resolvePayoutSendAmount } from '@/utils/payout-send'
import { GetImgSrcByChain, GetImgSrcByCrypto } from '@/utils/qrcode'
import { FindChainNamesByChains } from '@/utils/web3'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumericInput } from '@/components/ui/numeric-input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'
import { AddressBookRowType, CoinBalanceType, TronResourceType } from '@/utils/types'
import { LoadingBlock } from '@/components/Common/LoadingBlock'

const SuffixInput = ({ value, suffix }: { value: string | number; suffix: string }) => (
  <div className="relative w-[220px]">
    <Input value={value} disabled className="pr-14" />
    <span className="absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
      {suffix}
    </span>
  </div>
)

const TronSend = () => {
  const router = useRouter()
  const { payoutId } = router.query

  const [mainCoin, setMainCoin] = useState<COINS>()

  const [resourceType, setResourceType] = useState<TronResourceType>()
  const [addressBookrows, setAddressBookrows] = useState<AddressBookRowType[]>([])

  const [page, setPage] = useState<number>(1)
  const [fromAddress, setFromAddress] = useState<string>('')
  const [balance, setBalance] = useState<CoinBalanceType>({})
  const [destinationAddress, setDestinationAddress] = useState<string>('')
  const [amount, setAmount] = useState<string>('')

  const [networkFee, setNetworkFee] = useState<number>(0)
  const [blockExplorerLink, setBlockExplorerLink] = useState<string>('')
  const [coin, setCoin] = useState<COINS>()
  const [amountRed, setAmountRed] = useState<boolean>(false)

  const [isDisableDestinationAddress, setIsDisableDestinationAddress] = useState<boolean>(false)
  const [isDisableAmount, setIsDisableAmount] = useState<boolean>(false)
  const [isDisableCoin, setIsDisableCoin] = useState<boolean>(false)
  const [loading, setLoading] = useState(true)
  const hasPayout = Boolean(payoutId)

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

  const showSnack = (severity: 'success' | 'error', message: string) => {
    setSnackSeverity(severity)
    setSnackMessage(message)
    setSnackOpen(true)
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
          chain_id: CHAINS.TRON,
          store_id: storeId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })
      if (response.result) {
        setFromAddress(response.data.address)
        setBalance(response.data.balance)
        setMainCoin(response.data.mainCoin.name)
        setCoin((prev) => {
          if (prev) return prev
          if (hasPayout) return prev
          return response.data.mainCoin.name
        })

        const resources = await getAccountResource(network, response.data.address)
        const selected = (coin as COINS | undefined) || response.data.mainCoin.name
        await getFeeRate(network, selected, response.data.mainCoin.name, resources)
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const getAccountResource = async (network: string, address: string) => {
    try {
      const response: any = await axios.get(Http.find_account_resource, {
        params: {
          chain_id: CHAINS.TRON,
          network: network === 'mainnet' ? 1 : 2,
          address: address,
        },
      })
      if (response.result) {
        setResourceType({
          bandwidth: response.data.bandwidth,
          energy: response.data.energy,
        })
        return {
          bandwidth: response.data.bandwidth,
          energy: response.data.energy,
        } as TronResourceType
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    }
    return undefined
  }

  const getFeeRate = async (
    networkValue: string,
    selectedCoin?: COINS | string,
    main?: COINS | string,
    resources?: TronResourceType
  ) => {
    try {
      const response: any = await axios.get(Http.find_fee_rate, {
        params: {
          chain_id: CHAINS.TRON,
          network: networkValue === 'mainnet' ? 1 : 2,
        },
      })
      if (!response.result || !response.data) {
        setNetworkFee(selectedCoin && main && selectedCoin !== main ? 6.5 : 0.27)
        return
      }

      const nativeFee = Number(response.data.native ?? response.data.normal ?? 0.27)
      const tokenFee = Number(response.data.token ?? response.data.fast ?? 6.5)
      const res = resources ?? resourceType
      const bandwidth = Number(res?.bandwidth ?? 0)
      const energy = Number(res?.energy ?? 0)
      const isToken = Boolean(selectedCoin && main && selectedCoin !== main)

      if (isToken) {
        // Enough energy+bandwidth → near-zero burn; else show typical token burn.
        const fee = energy >= 65000 && bandwidth >= 345 ? Number(response.data.slow ?? 0) : tokenFee
        setNetworkFee(Number.isFinite(fee) && fee >= 0 ? fee : tokenFee)
      } else {
        const fee = bandwidth >= 268 ? Number(response.data.slow ?? 0) : nativeFee
        setNetworkFee(Number.isFinite(fee) && fee >= 0 ? fee : nativeFee)
      }
    } catch (e) {
      console.warn('Tron fee rate unavailable', e)
      setNetworkFee(selectedCoin && main && selectedCoin !== main ? 6.5 : 0.27)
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
          chain_id: CHAINS.TRON,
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

  const getPayoutInfo = async (id: any) => {
    try {
      const response: any = await axios.get(Http.find_payout_by_id, {
        params: {
          id: id,
        },
      })

      if (!response.result) return

      setDestinationAddress(response.data.address)
      if (response.data.crypto) {
        setCoin(response.data.crypto as COINS)
        setIsDisableCoin(true)
        void getFeeRate(network, response.data.crypto, mainCoin, resourceType)
      }
      setIsDisableDestinationAddress(true)
      setIsDisableAmount(true)

      const resolved = await resolvePayoutSendAmount(response.data, {
        chainId: CHAINS.TRON,
        network: network === 'mainnet' ? 1 : 2,
      })
      if (!resolved.ok) {
        showSnack('error', resolved.message)
        return
      }
      setAmount(resolved.amount)
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    }
  }

  const checkAddress = async (): Promise<boolean> => {
    if (destinationAddress === fromAddress) {
      return false
    }

    if (!destinationAddress || destinationAddress === '') {
      return false
    }

    try {
      const response: any = await axios.get(Http.checkout_chain_address, {
        params: {
          chain_id: CHAINS.TRON,
          address: destinationAddress,
          network: network === 'mainnet' ? 1 : 2,
        },
      })
      return response.result
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
      return false
    }
  }

  const checkAmount = (): boolean => {
    if (amount && BigIsPositive(amount) && BigGte(balance[String(coin)], amount)) {
      return true
    }

    return false
  }

  const onClickSignTransaction = async () => {
    if (!(await checkAddress())) {
      showSnack('error', 'The destination address cannot be empty or input errors')
      return
    }

    if (!checkAmount()) {
      showSnack('error', 'Insufficient balance or input error')
      return
    }

    // networkFee can be 0 when free bandwidth/energy covers the transfer.
    if (networkFee == null || !Number.isFinite(networkFee) || networkFee < 0) {
      showSnack('error', 'Network fee unavailable')
      return
    }

    if (coin === mainCoin) {
      if (!amount || BigGt(BigAdd(String(networkFee), amount), balance[String(mainCoin)])) {
        showSnack('error', 'Insufficient balance or Insufficient gas fee')
        return
      }
    } else {
      if (!amount || BigGt(String(networkFee), balance[String(mainCoin)])) {
        showSnack('error', 'Insufficient balance or Insufficient gas fee')
        return
      }
    }

    setPage(2)
  }

  const onClickSignAndPay = async () => {
    try {
      const { promptAccountPassword, promptWalletPasswordIfNeeded } = await import(
        '@/utils/wallet-password'
      )
      const accountPassword = await promptAccountPassword('Enter your account password to send')
      if (accountPassword === null) return
      const walletPassword = await promptWalletPasswordIfNeeded(walletId)
      if (walletPassword === null) return

      const response: any = await axios.post(Http.send_transaction, {
        account_password: accountPassword,
        wallet_password: walletPassword,
        chain_id: CHAINS.TRON,
        from_address: fromAddress,
        to_address: destinationAddress,
        network: network === 'mainnet' ? 1 : 2,
        wallet_id: walletId,
        user_id: userId,
        value: amount,
        coin: coin,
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
            showSnack('error', 'Could not update payout status.')
            return
          }
        }

        showSnack('success', 'Created successfully!')

        setBlockExplorerLink(GetBlockchainTxUrl(network === 'mainnet', response.data.hash))

        setPage(3)
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    }
  }

  useEffect(() => {
    if (payoutId) {
      getPayoutInfo(Number(payoutId))
    }
  }, [payoutId])

  useEffect(() => {
    getBalance(storeId, network)
  }, [storeId, network])

  useEffect(() => {
    getAddressBook(storeId, network)
  }, [storeId, network])

  return (
    <div className="mb-16 flex flex-col items-center">
      <div className="my-8 flex items-center justify-center gap-2">
        <Image
          src={GetImgSrcByChain(CHAINS.TRON)}
          alt="chain"
          width={50}
          height={50}
          className="h-12 w-12"
        />
        <h1 className="text-3xl font-bold tracking-tight">
          Send coin on{' '}
          {network === 'mainnet'
            ? FindChainNamesByChains(CHAINS.TRON) + ' mainnet'
            : FindChainNamesByChains(CHAINS.TRON) + ' testnet'}
        </h1>
      </div>

      <div className="mx-auto w-full max-w-screen-lg px-4">
        {loading && page === 1 ? <LoadingBlock label="Loading send…" /> : null}
        {!loading && page === 1 && (
          <div className="mx-auto max-w-2xl">
            <div className="space-y-2">
              <Label>From Address</Label>
              <Input value={fromAddress} disabled />
            </div>

            <div className="mt-6 space-y-2">
              <Label>Destination Address</Label>
              <Input
                value={destinationAddress}
                onChange={(e) => setDestinationAddress(e.target.value)}
                disabled={isDisableDestinationAddress}
              />
            </div>

            {addressBookrows && addressBookrows.length > 0 && (
              <div className="mt-6">
                <Label className="mb-2 block">Address books</Label>
                <div className="flex flex-wrap gap-2">
                  {addressBookrows.map((item, index) => (
                    <Badge
                      key={index}
                      variant="outline"
                      className="cursor-pointer px-3 py-1 font-normal hover:bg-muted"
                      onClick={() => setDestinationAddress(item.address)}
                    >
                      {OmitMiddleString(item.address)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6">
              <Label className="mb-2 block">
                Coin{isDisableCoin ? ' (locked by payout)' : ''}
              </Label>
              <div className="flex flex-wrap gap-2">
                {balance &&
                  Object.entries(balance)
                    .filter(([token]) => !isDisableCoin || token === coin)
                    .map(([token, tokenAmount], balanceIndex) => (
                    <button
                      key={balanceIndex}
                      type="button"
                      disabled={isDisableCoin}
                      onClick={() => {
                        if (isDisableCoin) return
                        setCoin(token as COINS)
                        void getFeeRate(network, token, mainCoin, resourceType)
                      }}
                      className={cn(
                        'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors',
                        token === coin
                          ? 'border-transparent bg-primary text-primary-foreground'
                          : 'hover:bg-muted',
                        isDisableCoin && 'cursor-not-allowed opacity-90'
                      )}
                    >
                      <Image
                        src={GetImgSrcByCrypto(token as COINS)}
                        alt="logo"
                        width={20}
                        height={20}
                        className="h-4 w-4"
                      />
                      {String(tokenAmount)} {token}
                    </button>
                  ))}
              </div>
            </div>

            <div className="mt-6 space-y-2">
              <Label>Amount</Label>
              <NumericInput
                value={amount}
                onValueChange={(next) => {
                  setAmount(next)
                  if (BigGt(next, balance[String(coin)])) {
                    setAmountRed(true)
                  } else {
                    setAmountRed(false)
                  }
                }}
                disabled={isDisableAmount}
              />
              {balance[String(coin)] && (
                <p
                  className={cn(
                    'text-sm font-semibold',
                    amountRed ? 'text-destructive' : 'text-muted-foreground'
                  )}
                >
                  Your available balance is {balance[String(coin)]} {coin}
                </p>
              )}
            </div>

            <div className="mt-6">
              <Label className="mb-2 block">Resource</Label>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className="px-3 py-1 font-normal">
                  Bandwidth: {resourceType?.bandwidth}
                </Badge>
                <Badge variant="outline" className="px-3 py-1 font-normal">
                  Energy: {resourceType?.energy}
                </Badge>
              </div>
            </div>

            <div className="mt-6">
              <Label className="mb-2 block">Network Fee</Label>
              <p className="font-semibold">
                {networkFee} {mainCoin}
              </p>
            </div>

            <Button className="mt-8" onClick={onClickSignTransaction}>
              Sign transaction
            </Button>
          </div>
        )}

        {page === 2 && (
          <div className="mx-auto max-w-md">
            <div className="mt-10 flex items-center justify-between gap-4">
              <span className="text-sm text-muted-foreground">Send to</span>
              <Input value={OmitMiddleString(destinationAddress)} disabled className="w-[220px]" />
            </div>

            <div className="mt-4 flex items-center justify-between gap-4">
              <span className="text-sm text-muted-foreground">Spend amount</span>
              <SuffixInput value={amount} suffix={String(coin)} />
            </div>

            <div className="mt-4 flex items-center justify-between gap-4">
              <span className="text-sm text-muted-foreground">Network fee</span>
              <SuffixInput value={networkFee} suffix={String(mainCoin)} />
            </div>

            <div className="mt-8 flex items-center justify-end gap-2">
              <Button variant="destructive" onClick={() => setPage(1)}>
                Reject
              </Button>
              <Button className="bg-green-600 hover:bg-green-700" onClick={onClickSignAndPay}>
                Sign & Pay
              </Button>
            </div>
          </div>
        )}

        {page === 3 && (
          <div className="mt-16 flex flex-col items-center text-center">
            <CheckCircle2 className="h-20 w-20 text-green-500" strokeWidth={1.5} />

            <p className="mt-4 text-xl font-bold">Payment Sent</p>
            <p className="mt-2 text-muted-foreground">
              Your transaction has been successfully sent
            </p>

            <Link
              href={blockExplorerLink}
              target="_blank"
              rel="noreferrer"
              className="mt-3 flex items-center justify-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <Eye className="h-4 w-4" />
              <span>View on Block Explorer</span>
            </Link>

            <Button
              size="lg"
              className="mt-16 w-full max-w-[500px]"
              onClick={() => {
                window.location.href = '/wallets/tron'
              }}
            >
              Done
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

export default TronSend
