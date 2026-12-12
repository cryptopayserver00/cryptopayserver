import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Image from 'next/image'
import Link from 'next/link'
import { ChevronRight, Copy, EyeOff } from 'lucide-react'
import { useSnackPresistStore, useUserPresistStore, useWalletPresistStore } from '@/lib/store'
import { BLOCKCHAIN, BLOCKCHAINNAMES } from '@/packages/constants/blockchain'
import axios from '@/utils/http/axios'
import { Http } from '@/utils/http/http'
import { FindChainIdsByChainNames, GetBlockchainAddressUrlByChainIds } from '@/utils/web3'
import { ManagePageHeader } from '@/components/Wallets/Manage/ManagePageHeader'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { useShallow } from 'zustand/react/shallow'
import { PrivateKeyRowType } from '@/utils/types'

const ManagePrivateKey = () => {
  const { t } = useTranslation()
  const [blockchains, setBlockchains] = useState<BLOCKCHAIN[]>()
  const [currentItem, setCurrentItem] = useState<BLOCKCHAIN>()
  const [open, setOpen] = useState<boolean>(false)
  const [rows, setRows] = useState<PrivateKeyRowType[]>([])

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

  const onClickPrivateKeyItem = async (item: BLOCKCHAIN) => {
    try {
      const { promptAccountPassword, promptWalletPasswordIfNeeded } = await import(
        '@/utils/wallet-password'
      )
      const accountPassword = await promptAccountPassword(
        t('wallets.manage.privateKey.promptAccountPassword')
      )
      if (accountPassword === null) return
      const walletPassword = await promptWalletPasswordIfNeeded(walletId)
      if (walletPassword === null) return

      const response: any = await axios.post(Http.find_private_key_by_chain_and_network, {
        wallet_id: walletId,
        chain_id: FindChainIdsByChainNames(item.name),
        network: item.isMainnet ? 1 : 2,
        account_password: accountPassword,
        wallet_password: walletPassword,
      })

      if (response.result) {
        const rows: PrivateKeyRowType[] = (response.data ?? []).map((element: any) => ({
          chainId: FindChainIdsByChainNames(item.name),
          isMainnet: item.isMainnet,
          address: element.address,
          privateKey: element.privateKey,
          view: false,
        }))

        setRows(rows)
      } else {
        showSnack('error', response.message || t('common.loadFailed'))
      }

      setCurrentItem(item)
      setOpen(true)
    } catch (e) {
      console.error(e)
      showSnack(
        'error',
        e instanceof Error ? e.message : t('wallets.manage.privateKey.exportFailed')
      )
    }
  }

  useEffect(() => {
    const value = BLOCKCHAINNAMES.filter((item: any) =>
      network === 'mainnet' ? item.isMainnet : !item.isMainnet
    )
    setBlockchains(value)
  }, [network])

  const toggleView = (index: number, value: boolean) => {
    const newRows = [...rows]
    newRows[index].view = value
    setRows(newRows)
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <ManagePageHeader
        title={t('wallets.manage.privateKey.title')}
        description={t('wallets.manage.privateKey.description')}
      />

      <nav className="divide-y rounded-xl border bg-card">
        {(blockchains ?? []).map((item) => (
          <button
            key={item.name}
            onClick={() => void onClickPrivateKeyItem(item)}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/50"
          >
            <Image src={item.icon} alt="" width={36} height={36} className="h-9 w-9" />
            <span className="flex-1 font-medium">{item.name}</span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </button>
        ))}
      </nav>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-lg max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
            <DialogHeader className="px-6 pt-6 pb-4 shrink-0">
              <DialogTitle>{currentItem?.name}</DialogTitle>
            </DialogHeader>

            <div className="overflow-y-auto px-6">
              <div className="space-y-6 py-2">
                {rows?.map((item, index) => (
                  <div key={index}>
                    {index > 0 && <Separator className="mb-6" />}

                    <Link
                      href={GetBlockchainAddressUrlByChainIds(
                        item.isMainnet,
                        item.chainId,
                        item.address
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="break-all text-sm text-primary hover:underline"
                    >
                      {item.address}
                    </Link>

                    <div className="mt-3">
                      {item.view ? (
                        <Textarea
                          value={item.privateKey}
                          disabled
                          rows={5}
                          className="resize-none font-mono text-xs whitespace-pre-wrap break-all"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleView(index, true)}
                          className="flex w-full flex-col items-center gap-1 rounded-md bg-black/90 px-4 py-6 text-center text-white transition-opacity hover:opacity-90"
                        >
                          <EyeOff className="h-6 w-6" />
                          <span className="mt-1 text-sm font-medium">
                            {t('wallets.manage.privateKey.clickToView')}
                          </span>
                          <span className="text-xs text-white/70">
                            {t('wallets.manage.privateKey.screenWarning')}
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="mt-2 flex items-center justify-end gap-2">
                      {item.view ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => toggleView(index, false)}
                        >
                          {t('wallets.manage.privateKey.hide')}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          className="bg-amber-500 text-white hover:bg-amber-600"
                          onClick={() => toggleView(index, true)}
                        >
                          {t('wallets.manage.privateKey.view')}
                        </Button>
                      )}

                      <Button
                        size="sm"
                        className="bg-green-600 hover:bg-green-700"
                        onClick={async () => {
                          await navigator.clipboard.writeText(item.privateKey)
                          showSnack('success', t('common.copySuccess'))
                        }}
                      >
                        <Copy className="mr-1.5 h-3.5 w-3.5" />
                        {t('common.copy')}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter className="pr-10 pb-8 shrink-0 border-t">
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t('common.close')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
    </div>
  )
}

export default ManagePrivateKey
