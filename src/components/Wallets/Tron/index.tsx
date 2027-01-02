import { useEffect, useState } from 'react'
import Image from 'next/image'
import { Copy, Settings } from 'lucide-react'

import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
  useWalletPresistStore,
} from '@/lib/store'
import { CHAINS, COINS } from '@/packages/constants/blockchain'
import { GetBlockchainAddressUrl } from '@/utils/chain/tron'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import TronSVG from '@/assets/chain/tron.svg'
import WalletTransactionsPanel from '@/components/Wallets/WalletTransactionsPanel'
import WalletNetworkPanel from '@/components/Wallets/WalletNetworkPanel'
import { GetImgSrcByCrypto } from '@/utils/qrcode'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { NumericInput } from '@/components/ui/numeric-input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useShallow } from 'zustand/react/shallow'
import { TronWalletType } from '@/utils/types'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { parseNumericInputOr, toNumericInputValue } from '@/utils/number'
import { useWalletReceiveOnly } from '@/hooks/useWalletReceiveOnly'
import { ReceiveOnlyHint } from '@/components/Wallet/ReceiveOnlyHint'

const Tron = () => {
  const { receiveOnly } = useWalletReceiveOnly()
  const [isSettings, setIsSettings] = useState<boolean>(false)
  const [wallet, setWallet] = useState<TronWalletType[]>([])
  const [loading, setLoading] = useState(true)

  const [settingId, setSettingId] = useState<number>(0)
  const [paymentExpire, setPaymentExpire] = useState<string>('')
  const [confirmBlock, setConfirmBlock] = useState<number>(0)
  const [showRecommendedFee, setShowRecommendedFee] = useState<boolean>(false)
  const [currentUsedAddressId, setCurrentUsedAddressId] = useState<number>(0)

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

  const onClickRescanAddress = async () => {
    await getTronWalletAddress(walletId, network)
    showSnack('success', 'Successful rescan!')
  }

  const getTronWalletAddress = async (walletId: number, network: string) => {
    try {
      const response: any = await axios.get(Http.find_wallet_address_by_chain_and_network, {
        params: {
          wallet_id: walletId,
          chain_id: CHAINS.TRON,
          network: network === 'mainnet' ? 1 : 2,
        },
      })

      if (response.result) {
        const rows: TronWalletType[] = (response.data ?? []).map((item: any) => ({
          id: item.id,
          address: item.address,
          type: item.note,
          balance: item.balance,
          txUrl: item.txUrl,
          transactions: item.transactions,
          resource: {
            bandwidth: item.resource.bandwidth,
            energy: item.resource.energy,
          },
        }))

        setWallet(rows)
      } else {
        showSnack('error', 'Could not load data.')
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    }
  }

  const getTronPaymentSetting = async (userId: number, storeId: number, network: string) => {
    try {
      const response: any = await axios.get(Http.find_payment_setting_by_chain_id, {
        params: {
          user_id: userId,
          chain_id: CHAINS.TRON,
          store_id: storeId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })

      if (response.result) {
        setSettingId(response.data.id)
        setPaymentExpire(toNumericInputValue(response.data.paymentExpire))
        setConfirmBlock(response.data.confirmBlock)
        setShowRecommendedFee(response.data.showRecommendedFee === 1)
        setCurrentUsedAddressId(
          response.data.currentUsedAddressId ? response.data.currentUsedAddressId : 0
        )
      } else {
        showSnack('error', 'Could not load data.')
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    }
  }

  const updatePaymentSetting = async () => {
    try {
      const response: any = await axios.put(Http.update_payment_setting_by_id, {
        id: settingId,
        payment_expire: parseNumericInputOr(paymentExpire, 0),
        confirm_block: confirmBlock,
        show_recommended_fee: showRecommendedFee ? 1 : 2,
        current_used_address_id: currentUsedAddressId,
      })
      if (response.result) {
        showSnack('success', 'Updated successfully!')
        await init(walletId, storeId, network)
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    }
  }

  const init = async (walletId: number, storeId: number, network: string) => {
    if (!walletId || !storeId) {
      setWallet([])
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      await Promise.all([
        getTronWalletAddress(walletId, network),
        getTronPaymentSetting(userId, storeId, network),
      ])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void init(walletId, storeId, network)
  }, [userId, walletId, storeId, network])

  return (
    <div>
      <div className="mx-auto max-w-screen-xl px-4">
        {receiveOnly ? <ReceiveOnlyHint className="mt-6" /> : null}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-10">
          <div className="flex items-center gap-2">
            <Image src={TronSVG} alt="tron" width={50} height={50} className="h-12 w-12" />
            <h2 className="text-lg font-semibold">Tron Wallet</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              disabled={loading || receiveOnly}
              onClick={() => {
                window.location.href = '/wallets/tron/send'
              }}
            >
              Send
            </Button>
            <Button
              disabled={loading}
              onClick={() => {
                window.location.href = `/wallets/receive?chainId=${
                  CHAINS.TRON
                }&storeId=${storeId}&network=${network}`
              }}
            >
              Receive
            </Button>
            <Button
              disabled={loading || receiveOnly}
              onClick={() => {
                window.location.href = '/wallets/manage/privatekey'
              }}
            >
              Private Key
            </Button>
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
          <LoadingBlock label="Loading Tron Wallet…" />
        ) : (
          <>
        <WalletNetworkPanel
          className="mt-10"
          chainId={CHAINS.TRON}
          network={network}
          disabled={loading}
        />
        <div className="mt-10">
          {isSettings ? (
            <div className="max-w-md">
              <h3 className="text-lg font-semibold">Payment</h3>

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
                  <NumericInput
                    value={paymentExpire}
                    onValueChange={setPaymentExpire}
                    maxDecimals={0}
                    className="pr-20"
                  />
                  <span className="absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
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

              <div className="mt-4 flex items-center gap-3">
                <Switch checked={showRecommendedFee} onCheckedChange={setShowRecommendedFee} />
                <Label className="cursor-pointer" onClick={() => setShowRecommendedFee((v) => !v)}>
                  Show recommended fee
                </Label>
              </div>

              <Button className="mt-6" onClick={updatePaymentSetting}>
                Save Payment Settings
              </Button>
            </div>
          ) : (
            <div className="space-y-16">
              {wallet &&
                wallet.length > 0 &&
                wallet.map((item, index) => (
                  <div key={index}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-lg font-semibold">{item.type}</p>

                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(item.address)
                            showSnack('success', 'Copied successfully')
                          }}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors hover:bg-muted"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          {item.address}
                        </button>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {item.balance &&
                            Object.entries(item.balance).map(([coin, amount], balanceIndex) => (
                              <Badge
                                key={balanceIndex}
                                variant="outline"
                                className="gap-1.5 px-3 py-1 font-normal"
                              >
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

                    <div className="mt-4 flex flex-wrap justify-center gap-4 sm:justify-around">
                      <Card className="flex-1 min-w-[160px]">
                        <CardContent className="py-6 text-center">
                          <p className="text-muted-foreground">Energy</p>
                          <p className="mt-2 font-semibold">{item.resource.energy}</p>
                        </CardContent>
                      </Card>

                      <Card className="flex-1 min-w-[160px]">
                        <CardContent className="py-6 text-center">
                          <p className="text-muted-foreground">Bandwidth</p>
                          <p className="mt-2 font-semibold">{item.resource.bandwidth}</p>
                        </CardContent>
                      </Card>
                    </div>

                    <div className="mt-6">
                      <WalletTransactionsPanel
                        chainId={CHAINS.TRON}
                        network={network}
                        transactions={item.transactions}
                        actions={
                          <Button variant="outline" asChild>
                            <a
                              href={GetBlockchainAddressUrl(network === 'mainnet', item.address)}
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
    </div>
  )
}

export default Tron
