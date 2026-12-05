import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { CheckCircle2, Eye } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumericInput } from '@/components/ui/numeric-input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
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
  BigDiv,
  BigGt,
  BigGte,
  BigIsPositive,
  BigMul,
  FormatCryptoAmount,
} from '@/utils/number'
import { OmitMiddleString } from '@/utils/strings'
import { GetBlockchainTxUrl } from '@/utils/chain/bch'
import { PAYOUT_STATUS } from '@/packages/constants'
import { resolvePayoutSendAmount } from '@/utils/payout-send'
import { GetImgSrcByChain, GetImgSrcByCrypto } from '@/utils/qrcode'
import { FindChainNamesByChains } from '@/utils/web3'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'
import { AddressBookRowType, CoinBalanceType } from '@/utils/types'
import { LoadingBlock } from '@/components/Common/LoadingBlock'

const BitcoinCashSend = () => {
  const router = useRouter()
  const { payoutId } = router.query

  const [mainCoin, setMainCoin] = useState<COINS>()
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
          chain_id: CHAINS.BITCOINCASH,
          store_id: storeId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })
      if (response.result) {
        setFromAddress(response.data.address)
        setBalance(response.data.balance)
        setMainCoin(response.data.mainCoin.name)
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

  const getAddressBook = async (storeIdValue: number, networkValue: string) => {
    if (!storeIdValue) {
      setAddressBookrows([])
      return
    }
    try {
      const response: any = await axios.get(Http.find_address_book, {
        params: {
          store_id: storeIdValue,
          chain_id: CHAINS.BITCOINCASH,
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
      const response: any = await axios.get(Http.find_payout_by_id, { params: { id } })

      if (!response.result) return

      setDestinationAddress(response.data.address)
      if (response.data.crypto) {
        setCoin(response.data.crypto as COINS)
        setIsDisableCoin(true)
      }
      setIsDisableDestinationAddress(true)
      setIsDisableAmount(true)

      const resolved = await resolvePayoutSendAmount(response.data, {
        chainId: CHAINS.BITCOINCASH,
        network: network === 'mainnet' ? 1 : 2,
      })
      if (!resolved.ok) {
        setSnackSeverity('error')
        setSnackMessage(resolved.message)
        setSnackOpen(true)
        return
      }
      setAmount(resolved.amount)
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
          chain_id: CHAINS.BITCOINCASH,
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
      amount &&
      networkFee &&
      BigIsPositive(amount) &&
      BigGte(balance[String(coin)], BigAdd(amount, String(networkFee)))
    )

  const onClickSignTransaction = async () => {
    if (!(await checkAddress())) {
      setSnackSeverity('error')
      setSnackMessage('The destination address cannot be empty or input errors')
      setSnackOpen(true)
      return
    }

    if (!checkAmount()) {
      setSnackSeverity('error')
      setSnackMessage('Insufficient balance or input error')
      setSnackOpen(true)
      return
    }

    if (coin === mainCoin) {
      if (
        !networkFee ||
        !amount ||
        BigGt(BigAdd(String(networkFee || 0), amount), balance[String(mainCoin)])
      ) {
        setSnackSeverity('error')
        setSnackMessage('Insufficient balance or Insufficient gas fee')
        setSnackOpen(true)
        return
      }
    } else {
      if (!networkFee || !amount || BigGt(String(networkFee), balance[String(mainCoin)])) {
        setSnackSeverity('error')
        setSnackMessage('Insufficient balance or Insufficient gas fee')
        setSnackOpen(true)
        return
      }
    }

    if (networkFee && networkFee > 0) setPage(2)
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
        chain_id: CHAINS.BITCOINCASH,
        from_address: fromAddress,
        to_address: destinationAddress,
        network: network === 'mainnet' ? 1 : 2,
        wallet_id: walletId,
        user_id: userId,
        value: amount,
        coin,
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
            setSnackMessage('Could not update payout status.')
            setSnackOpen(true)
            return
          }
        }

        setSnackSeverity('success')
        setSnackMessage('Created successfully!')
        setSnackOpen(true)
        setBlockExplorerLink(GetBlockchainTxUrl(network === 'mainnet', response.data.hash))
        setPage(3)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  /** Conservative 1-in/2-out P2PKH size; real fee is chosen by mainnet-js on send. */
  const BCH_FEE_BYTE_LENGTH = 226

  const getFeeRate = async (networkValue: string) => {
    try {
      const response: any = await axios.get(Http.find_fee_rate, {
        params: {
          chain_id: CHAINS.BITCOINCASH,
          network: networkValue === 'mainnet' ? 1 : 2,
        },
      })
      if (response.result && response.data) {
        const satPerByte = Number(response.data.fastest ?? response.data.hour ?? 1)
        const rate = Number.isFinite(satPerByte) && satPerByte > 0 ? satPerByte : 1
        const feeBch = Number(
          FormatCryptoAmount(BigDiv(BigMul(String(BCH_FEE_BYTE_LENGTH), String(rate)), '100000000'), 8)
        )
        setNetworkFee(feeBch > 0 ? feeBch : 0.00000226)
        return
      }
    } catch (e) {
      console.warn('BCH fee rate unavailable', e)
    }
    setNetworkFee(0.00000226)
  }

  useEffect(() => {
    if (payoutId) {
      getPayoutInfo(payoutId)
    }
  }, [payoutId])

  useEffect(() => {
    getBalance(storeId, network)
  }, [storeId, network])

  useEffect(() => {
    getAddressBook(storeId, network)
  }, [storeId, network])

  useEffect(() => {
    getFeeRate(network)
  }, [network])

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 pb-16">
      <div className="flex items-center justify-center gap-2 py-8">
        <Image
          src={GetImgSrcByChain(CHAINS.BITCOINCASH)}
          alt="chain"
          width={44}
          height={44}
          className="h-11 w-11"
        />
        <h1 className="text-2xl font-semibold">
          Send coin on{' '}
          {network === 'mainnet'
            ? FindChainNamesByChains(CHAINS.BITCOINCASH) + ' mainnet'
            : FindChainNamesByChains(CHAINS.BITCOINCASH) + ' testnet'}
        </h1>
      </div>

      <div className="w-full">
        {loading && page === 1 ? <LoadingBlock label="Loading send…" /> : null}
        {!loading && page === 1 && (
          <div className="space-y-6">
            <div className="space-y-2">
              <Label>From Address</Label>
              <Input value={fromAddress} disabled className="font-mono" />
            </div>

            <div className="space-y-2">
              <Label>Destination Address</Label>
              <Input
                value={destinationAddress}
                onChange={(e) => setDestinationAddress(e.target.value)}
                disabled={isDisableDestinationAddress}
                className="font-mono"
              />
            </div>

            {addressBookrows.length > 0 && (
              <div className="space-y-2">
                <Label>Address books</Label>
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
              <Label>Coin{isDisableCoin ? ' (locked by payout)' : ''}</Label>
              <div className="flex flex-wrap gap-2">
                {(isDisableCoin && coin
                  ? [[String(coin), balance[String(coin)] ?? '0'] as const]
                  : Object.entries(balance)
                ).map(([token, amt], balanceIndex) => (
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
              <Label>Amount</Label>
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
                  Your available balance is {balance[String(coin)]} {coin}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label>Network Fee</Label>
              <p className="font-bold">
                {networkFee} {mainCoin}
              </p>
            </div>

            <Button size="lg" className="mt-4" onClick={onClickSignTransaction}>
              Sign Transaction
            </Button>
          </div>
        )}

        {page === 2 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <span className="text-muted-foreground">Send to</span>
              <Input
                value={OmitMiddleString(destinationAddress)}
                disabled
                className="w-[220px] font-mono text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <span className="text-muted-foreground">Spend amount</span>
              <div className="relative">
                <Input value={amount} disabled className="w-[220px] pr-14 font-mono text-sm" />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  {coin}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <span className="text-muted-foreground">Network fee</span>
              <div className="relative">
                <Input
                  value={String(networkFee)}
                  disabled
                  className="w-[220px] pr-14 font-mono text-sm"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  {mainCoin}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-6">
              <Button variant="destructive" onClick={() => setPage(1)}>
                Reject
              </Button>
              <Button className="bg-emerald-600 hover:bg-emerald-500" onClick={onClickSignAndPay}>
                Sign & Pay
              </Button>
            </div>
          </div>
        )}

        {page === 3 && (
          <div className="mt-10 text-center">
            <CheckCircle2 className="mx-auto h-20 w-20 text-emerald-500" />
            <p className="mt-4 text-xl font-bold">Payment Sent</p>
            <p className="mt-2 text-muted-foreground">
              Your transaction has been successfully sent
            </p>
            <Link
              href={blockExplorerLink}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center justify-center gap-1.5 text-primary hover:underline"
            >
              <Eye className="h-4 w-4" /> View on Block Explorer
            </Link>
            <div className="mt-10">
              <Button
                size="lg"
                className="w-full max-w-md"
                onClick={() => (window.location.href = '/wallets/bitcoincash')}
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default BitcoinCashSend
