import { useEffect, useState } from 'react'
import Image, { StaticImageData } from 'next/image'
import { Copy, Settings, UserCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
import WalletTransactionsPanel from '@/components/Wallets/WalletTransactionsPanel'
import { GetImgSrcByCrypto } from '@/utils/qrcode'
import { useShallow } from 'zustand/react/shallow'
import { ChainWalletType, UtxoFeeType } from '@/utils/types'
import { LoadingBlock } from '@/components/Common/LoadingBlock'

const FEE_TIERS: { key: keyof UtxoFeeType; label: string }[] = [
  { key: 'minimum', label: 'Minimum' },
  { key: 'economy', label: 'Economy' },
  { key: 'hour', label: 'Hour' },
  { key: 'halfHour', label: 'HalfHour' },
  { key: 'fastest', label: 'Fastest' },
]

type Props = {
  chainId: CHAINS
  displayName: string
  chainSvg: StaticImageData | string
  sendHref: string
  rescanRedirectHref?: string
  showPrivateKeyButton?: boolean
  getBlockchainAddressUrl: (isMainnet: boolean, address: string) => string
}

const UtxoChainWalletPage = ({
  chainId,
  displayName,
  chainSvg,
  sendHref,
  showPrivateKeyButton = false,
  getBlockchainAddressUrl,
}: Props) => {
  const [isSettings, setIsSettings] = useState<boolean>(false)
  const [wallet, setWallet] = useState<ChainWalletType[]>([])
  const [feeObj, setFeeObj] = useState<UtxoFeeType>()
  const [settingId, setSettingId] = useState<number>(0)
  const [paymentExpire, setPaymentExpire] = useState<number>(0)
  const [confirmBlock, setConfirmBlock] = useState<number>(0)
  const [showRecommendedFee, setShowRecommendedFee] = useState<boolean>(false)
  const [currentUsedAddressId, setCurrentUsedAddressId] = useState<number>(0)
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

  const updatePaymentSetting = async () => {
    try {
      const response: any = await axios.put(Http.update_payment_setting_by_id, {
        id: settingId,
        payment_expire: paymentExpire,
        confirm_block: confirmBlock,
        show_recommended_fee: showRecommendedFee ? 1 : 2,
        current_used_address_id: currentUsedAddressId,
      })
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage('Updated successfully!')
        setSnackOpen(true)
        await init(userId, storeId, walletId, network)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const getWalletAddress = async (walletId: number, network: string) => {
    try {
      const response: any = await axios.get(Http.find_wallet_address_by_chain_and_network, {
        params: {
          wallet_id: walletId,
          chain_id: chainId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })

      if (response.result) {
        const ws: ChainWalletType[] = (response.data ?? []).map((item: any) => ({
          id: item.id,
          address: item.address,
          type: item.note,
          balance: item.balance,
          txUrl: item.txUrl,
          transactions: item.transactions,
        }))

        setWallet(ws)
      } else {
        setSnackSeverity('error')
        setSnackMessage('Could not load data.')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const getPaymentSetting = async (userId: number, storeId: number, network: string) => {
    try {
      const response: any = await axios.get(Http.find_payment_setting_by_chain_id, {
        params: {
          user_id: userId,
          chain_id: chainId,
          store_id: storeId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })

      if (response.result) {
        setSettingId(response.data.id)
        setPaymentExpire(response.data.paymentExpire)
        setConfirmBlock(response.data.confirmBlock)
        setShowRecommendedFee(response.data.showRecommendedFee === 1)
        setCurrentUsedAddressId(
          response.data.currentUsedAddressId ? response.data.currentUsedAddressId : 0
        )
      } else {
        setSnackSeverity('error')
        setSnackMessage('Could not load data.')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const getFeeRate = async (network: string) => {
    try {
      const response: any = await axios.get(Http.find_fee_rate, {
        params: { chain_id: chainId, network: network === 'mainnet' ? 1 : 2 },
      })
      if (response.result) {
        setFeeObj({
          fastest: response.data.fastest,
          halfHour: response.data.halfHour,
          hour: response.data.hour,
          economy: response.data.economy,
          minimum: response.data.minimum,
        })
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const onClickRescanAddress = async () => {
    await getWalletAddress(walletId, network)
    setSnackSeverity('success')
    setSnackMessage('Successful rescan!')
    setSnackOpen(true)
  }

  const init = async (userId: number, storeId: number, walletId: number, network: string) => {
    if (!walletId || !storeId) {
      setWallet([])
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      await Promise.all([
        getWalletAddress(walletId, network),
        getPaymentSetting(userId, storeId, network),
        getFeeRate(network),
      ])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void init(userId, storeId, walletId, network)
  }, [userId, storeId, walletId, network])

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center">
          <Image src={chainSvg} alt="chain" width={44} height={44} className="h-11 w-11" />
          <h1 className="pl-2 text-xl font-semibold">{displayName}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => (window.location.href = sendHref)} disabled={loading}>
            Send
          </Button>
          <Button
            disabled={loading}
            onClick={() =>
              (window.location.href = `/wallets/receive?chainId=${chainId}&storeId=${storeId}&network=${network}`)
            }
          >
            Receive
          </Button>
          {showPrivateKeyButton && (
            <Button
              disabled={loading}
              onClick={() => (window.location.href = '/wallets/manage/privatekey')}
            >
              Private Key
            </Button>
          )}
          <Button onClick={onClickRescanAddress} disabled={loading}>
            Rescan address
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Wallet settings"
            aria-pressed={isSettings}
            disabled={loading}
            onClick={() => setIsSettings(!isSettings)}
          >
            <Settings className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {loading ? (
        <LoadingBlock label={`Loading ${displayName}…`} />
      ) : (
      <>
      <div className="mt-12">
        <h2 className="text-lg font-semibold">Transaction Fee</h2>
        <div className="mt-4 grid grid-cols-2 gap-4 text-center sm:grid-cols-5">
          {FEE_TIERS.map(({ key, label }) => (
            <Card key={key}>
              <CardContent className="py-6">
                <p className="text-muted-foreground">{label}</p>
                <p className="mt-2 text-lg font-bold">{feeObj?.[key]} sat/vB</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      <div className="mt-12">
        {isSettings ? (
          <div className="max-w-xl">
            <h2 className="text-lg font-semibold">Payment</h2>

            <div className="mt-4 space-y-2">
              <Label>The transaction address currently used</Label>
              <Select
                value={String(currentUsedAddressId)}
                onValueChange={(v) => setCurrentUsedAddressId(Number(v))}
              >
                <SelectTrigger className="w-[320px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">None</SelectItem>
                  {wallet.map((item, index) => (
                    <SelectItem value={String(item.id)} key={index}>
                      {item.address}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="mt-4 space-y-2">
              <Label>
                Payment invalid if the transaction fails to confirm … after invoice expiration
              </Label>
              <div className="relative w-[220px]">
                <Input
                  type="number"
                  value={paymentExpire}
                  onChange={(e) => setPaymentExpire(Number(e.target.value))}
                  className="pr-16"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  minutes
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <Label>Consider the invoice settled when the payment transaction …</Label>
              <Select
                value={String(confirmBlock)}
                onValueChange={(v) => setConfirmBlock(Number(v))}
              >
                <SelectTrigger className="w-[320px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Is unconfirmed</SelectItem>
                  <SelectItem value="1">Has at least 1 confirmation</SelectItem>
                  <SelectItem value="2">Has at least 2 confirmations</SelectItem>
                  <SelectItem value="3">Has at least 6 confirmations</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <Switch checked={showRecommendedFee} onCheckedChange={setShowRecommendedFee} />
              <Label>Show recommended fee</Label>
            </div>

            <Button className="mt-6" onClick={updatePaymentSetting}>
              Save Payment Settings
            </Button>
          </div>
        ) : (
          <div className="space-y-10">
            {wallet.map((item, index) => (
              <div key={index}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-lg font-bold">{item.type}</p>
                    <button
                      onClick={async () => {
                        await navigator.clipboard.writeText(item.address)
                        setSnackMessage('Copied successfully')
                        setSnackSeverity('success')
                        setSnackOpen(true)
                      }}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm hover:bg-accent"
                    >
                      <UserCircle2 className="h-4 w-4" />
                      {item.address}
                      <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                    </button>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {item.balance &&
                        Object.entries(item.balance).map(([coin, amount], balanceIndex) => (
                          <Badge key={balanceIndex} variant="outline" className="gap-1.5 py-1.5">
                            <Image
                              src={GetImgSrcByCrypto(coin as COINS)}
                              alt="logo"
                              width={16}
                              height={16}
                              className="h-4 w-4"
                            />
                            {String(amount)} {coin}
                          </Badge>
                        ))}
                    </div>
                  </div>
                </div>
                <div className="mt-5">
                  <WalletTransactionsPanel
                    chainId={chainId}
                    network={network}
                    transactions={item.transactions}
                    actions={
                      <Button variant="outline" asChild>
                        <a
                          href={getBlockchainAddressUrl(network === 'mainnet', item.address)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Check onChain
                        </a>
                      </Button>
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      </>
      )}
    </div>
  )
}

export default UtxoChainWalletPage
