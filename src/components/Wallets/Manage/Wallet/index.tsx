import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { AlertTriangle, Info, Loader2, RefreshCw, Wallet } from 'lucide-react'
import { ManagePageHeader } from '@/components/Wallets/Manage/ManagePageHeader'
import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
  useWalletPresistStore,
} from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { BLOCKCHAINNAMES, CHAINS, COINS } from '@/packages/constants/blockchain'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'
import { BlockchainCoinType, BlockchainType, CoinScanStatus } from '@/utils/types'
import { LoadingBlock } from '@/components/Common/LoadingBlock'

function resolveScanStatus(
  respScan: { result?: boolean; data?: any[] } | null | undefined,
  chainId: number,
  address: string
): CoinScanStatus {
  if (!respScan) return 'unknown'
  // All wallets registered successfully with blockscan.
  if (respScan.result === true) return 'scanned'
  // Partial failure payload lists addresses that were NOT registered.
  if (Array.isArray(respScan.data)) {
    if (!address) return 'not_scanned'
    const failed = respScan.data.find(
      (item: any) => item.chainId === chainId && item.address === address
    )
    return failed ? 'not_scanned' : 'scanned'
  }
  // Blockscan unavailable / misconfigured — do not pretend everything is scanned.
  return 'unknown'
}

function ScanBadge({ status }: { status: CoinScanStatus }) {
  if (status === 'scanned') {
    return (
      <Badge className="border-transparent bg-green-100 text-green-800 hover:bg-green-100">
        Scanned
      </Badge>
    )
  }
  if (status === 'not_scanned') {
    return (
      <Badge className="border-transparent bg-red-100 text-red-800 hover:bg-red-100">
        Not scanned
      </Badge>
    )
  }
  return (
    <Badge className="border-transparent bg-slate-100 text-slate-700 hover:bg-slate-100">
      Scan unknown
    </Badge>
  )
}

const ManageWallet = () => {
  const [openExplain, setOpenExplain] = useState(false)
  const [walletName, setWalletName] = useState('')
  const [newWalletName, setNewWalletName] = useState('')
  const [isBackup, setIsBackup] = useState(false)
  const [open, setOpen] = useState(false)
  const [blockchains, setBlockchains] = useState<BlockchainType[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [togglingKey, setTogglingKey] = useState<string | null>(null)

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

  const handleClose = () => {
    setNewWalletName('')
    setOpen(false)
  }

  const getWalletInfo = async (id: number) => {
    const response: any = await axios.get(Http.find_wallet_by_id, {
      params: { id },
    })

    if (response.result && response.data) {
      setWalletName(response.data.name || '')
      setIsBackup(response.data.isBackup === 1 || response.data.isBackup === true)
    }
  }

  const onClickRename = async () => {
    const next = newWalletName.trim()
    if (!next) {
      showSnack('error', 'Please enter a valid name')
      return
    }

    try {
      setRenaming(true)
      const response: any = await axios.put(Http.update_name_by_wallet_id, {
        wallet_id: walletId,
        name: next,
      })
      if (response.result) {
        await getWalletInfo(walletId)
        handleClose()
        showSnack('success', 'Updated successfully!')
      } else {
        showSnack('error', response.message || 'Update failed!')
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setRenaming(false)
    }
  }

  const onChangeCoin = async (chainId: CHAINS, coinName: COINS) => {
    const key = `${chainId}:${coinName}`
    if (togglingKey) return

    try {
      setTogglingKey(key)
      const response: any = await axios.put(Http.update_wallet_coin_enable_by_id, {
        user_id: userId,
        store_id: storeId,
        chain_id: chainId,
        name: coinName,
        network: network === 'mainnet' ? 1 : 2,
      })

      if (response.result) {
        await getWalletManage(walletId, storeId, network)
        showSnack('success', 'Updated successfully!')
      } else {
        showSnack('error', response.message || 'Update failed!')
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setTogglingKey(null)
    }
  }

  const getWalletManage = async (id: number, sid: number, net: string) => {
    const response: any = await axios.get(Http.find_wallet_manage_by_network, {
      params: {
        wallet_id: id,
        store_id: sid,
        network: net === 'mainnet' ? 1 : 2,
      },
    })
    if (!response.result) {
      setBlockchains([])
      return
    }

    const respBalances = response.data.balances
    const respCoins = response.data.coins
    const respScan = response.data.scan

    const chainDefs = BLOCKCHAINNAMES.filter((item) =>
      net === 'mainnet' ? item.isMainnet : !item.isMainnet
    )

    const next: BlockchainType[] = []
    for (const chain of chainDefs) {
      const coins: BlockchainCoinType[] = []
      for (const coin of chain.coins) {
        const findBalance = respBalances?.find((item: any) => item.chainId === coin.chainId)
        const address = findBalance?.address ? String(findBalance.address) : ''
        const enabled = !!respCoins?.find(
          (item: any) => item.chainId === coin.chainId && item.name === coin.name
        )?.enabled

        coins.push({
          chainId: coin.chainId,
          icon: coin.icon,
          name: coin.name,
          isMainCoin: coin.isMainCoin,
          address,
          enabled,
          scan: resolveScanStatus(respScan, coin.chainId, address),
        })
      }

      next.push({
        icon: chain.icon,
        name: chain.name,
        desc: chain.desc,
        coins,
      })
    }

    setBlockchains(next)
  }

  const onClickRefresh = async () => {
    if (!walletId || !storeId || refreshing) return
    try {
      setRefreshing(true)
      await getWalletManage(walletId, storeId, network)
      showSnack('success', 'Coin list refreshed')
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setRefreshing(false)
    }
  }

  const init = async (sid: number, id: number, net: string) => {
    if (!id || !sid) {
      setWalletName('')
      setIsBackup(false)
      setBlockchains([])
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      await Promise.all([getWalletInfo(id), getWalletManage(id, sid, net)])
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void init(storeId, walletId, network)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletId, storeId, network])

  const defaultExpandedValues = blockchains.slice(0, 2).map((_, index) => `item-${index}`)

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <ManagePageHeader title="Wallet & coins" />
        <LoadingBlock label="Loading wallet…" />
      </div>
    )
  }

  if (!walletId || !storeId) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <ManagePageHeader
          title="Wallet & coins"
          description="Rename wallet, check backup status, and enable tokens for invoices."
        />
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              No active wallet
            </CardTitle>
            <CardDescription>
              Select or create a wallet for this store to manage coins and backup status.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/wallet/create">Create wallet</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/wallets/manage">Back to management</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <ManagePageHeader
        title="Wallet & coins"
        description="Rename wallet, check backup status, and enable tokens for invoices."
      />

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted">
                <Wallet className="h-5 w-5 text-muted-foreground" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold">{walletName || 'Untitled wallet'}</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <Badge
                    className={cn(
                      'border-transparent',
                      isBackup
                        ? 'bg-green-100 text-green-800 hover:bg-green-100'
                        : 'bg-amber-100 text-amber-900 hover:bg-amber-100'
                    )}
                  >
                    {isBackup ? 'Backed up' : 'Backup needed'}
                  </Badge>
                  <Badge variant="outline" className="capitalize">
                    {network}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => {
                setNewWalletName(walletName)
                setOpen(true)
              }}>
                Rename
              </Button>
              {!isBackup ? (
                <Button className="bg-teal-800 hover:bg-teal-700" asChild>
                  <Link href="/wallet/phrase/intro">Back up wallet</Link>
                </Button>
              ) : (
                <Button variant="outline" asChild>
                  <Link href="/wallet/phrase/intro">View backup</Link>
                </Button>
              )}
            </div>
          </div>

          <div className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
              <div className="flex items-center gap-1">
                <h2 className="text-lg font-semibold">Coin management</h2>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="About coin management"
                  aria-expanded={openExplain}
                  onClick={() => setOpenExplain(!openExplain)}
                >
                  <Info className="h-5 w-5 text-muted-foreground" />
                </Button>
              </div>

              <Button variant="outline" onClick={() => void onClickRefresh()} disabled={refreshing}>
                {refreshing ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="mr-2 h-4 w-4" />
                )}
                Refresh
              </Button>
            </div>

            {openExplain ? (
              <Alert className="mb-4 border-blue-200 bg-blue-50 text-blue-900">
                <Info className="h-4 w-4 !text-blue-600" />
                <AlertTitle>How this works</AlertTitle>
                <AlertDescription className="space-y-2 text-blue-800">
                  <p>
                    <span className="font-medium">Refresh</span> reloads coin enable flags and
                    blockscan registration for the current network.
                  </p>
                  <p>
                    <span className="font-medium">Scanned</span> means the address is registered for
                    payment matching. <span className="font-medium">Not scanned</span> means
                    registration failed. <span className="font-medium">Scan unknown</span> means
                    blockscan is offline or not configured.
                  </p>
                  <p>
                    <span className="font-medium">Enable / disable</span> controls whether the token
                    appears when creating invoices for this store.
                  </p>
                </AlertDescription>
              </Alert>
            ) : null}

            {blockchains.length === 0 ? (
              <div className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
                No chains available for the current network.
              </div>
            ) : (
              <Accordion type="multiple" defaultValue={defaultExpandedValues}>
                {blockchains.map((item, index) => (
                  <AccordionItem value={`item-${index}`} key={item.name}>
                    <AccordionTrigger>
                      <div className="flex items-center gap-2">
                        <Image
                          src={item.icon}
                          alt=""
                          width={32}
                          height={32}
                          className="h-8 w-8"
                        />
                        <span>{item.name}</span>
                        <Badge variant="secondary" className="font-normal">
                          {item.coins.filter((c) => c.enabled).length}/{item.coins.length} on
                        </Badge>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <p className="text-muted-foreground">{item.desc}</p>
                      <div className="mt-4 space-y-2">
                        {item.coins.map((coinItem) => {
                          const key = `${coinItem.chainId}:${coinItem.name}`
                          const busy = togglingKey === key
                          return (
                            <div
                              key={key}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2.5"
                            >
                              <div className="flex min-w-0 flex-wrap items-center gap-2">
                                <Image
                                  src={coinItem.icon}
                                  alt=""
                                  width={32}
                                  height={32}
                                  className="h-8 w-8"
                                />
                                <span className="font-medium">{coinItem.name}</span>
                                {coinItem.isMainCoin ? (
                                  <Badge className="border-transparent bg-sky-100 text-sky-800 hover:bg-sky-100">
                                    Main coin
                                  </Badge>
                                ) : null}
                                <ScanBadge status={coinItem.scan} />
                              </div>
                              <div className="flex items-center gap-2">
                                {busy ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
                                <Switch
                                  checked={coinItem.enabled}
                                  disabled={Boolean(togglingKey)}
                                  onCheckedChange={() =>
                                    void onChangeCoin(coinItem.chainId, coinItem.name)
                                  }
                                  aria-label={`Toggle ${coinItem.name}`}
                                />
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : handleClose())}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename wallet</DialogTitle>
          </DialogHeader>

          <Input
            autoFocus
            value={newWalletName}
            placeholder="Wallet name"
            onChange={(e) => setNewWalletName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void onClickRename()
            }}
          />

          <DialogFooter>
            <Button variant="outline" onClick={handleClose} disabled={renaming}>
              Cancel
            </Button>
            <Button
              className="bg-teal-800 hover:bg-teal-700"
              onClick={() => void onClickRename()}
              disabled={renaming || !newWalletName.trim()}
            >
              {renaming ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default ManageWallet
