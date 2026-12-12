import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Image from 'next/image'
import { useUserPresistStore } from '@/lib/store'
import { BLOCKCHAIN, BLOCKCHAINNAMES } from '@/packages/constants/blockchain'
import { ManagePageHeader } from '@/components/Wallets/Manage/ManagePageHeader'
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
import { Label } from '@/components/ui/label'
import { useShallow } from 'zustand/react/shallow'

const ManageNetwork = () => {
  const { t } = useTranslation()
  const [blockchains, setBlockchains] = useState<BLOCKCHAIN[]>([])
  const [currentItem, setCurrentItem] = useState<BLOCKCHAIN>()
  const [open, setOpen] = useState(false)

  const { network } = useUserPresistStore(
    useShallow((state) => ({
      network: state.network,
    }))
  )

  useEffect(() => {
    const value = BLOCKCHAINNAMES.filter((item) =>
      network === 'mainnet' ? item.isMainnet : !item.isMainnet
    )
    setBlockchains(value)
  }, [network])

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <ManagePageHeader
        title={t('wallets.manage.network.title')}
        description={t('wallets.manage.network.description', { network })}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {blockchains.map((item) => (
          <Card key={item.name} className="flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Image src={item.icon} alt="" width={36} height={36} className="h-9 w-9 shrink-0" />
                  <CardTitle className="truncate text-base">{item.name}</CardTitle>
                </div>
                <Badge className="shrink-0 border-transparent bg-green-100 text-green-800 hover:bg-green-100">
                  {t('wallets.manage.network.active')}
                </Badge>
              </div>
              <CardDescription className="line-clamp-3">{item.desc}</CardDescription>
            </CardHeader>
            <CardContent className="mt-auto">
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setCurrentItem(item)
                  setOpen(true)
                }}
              >
                {t('wallets.manage.network.viewDetails')}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {blockchains.length === 0 ? (
        <div className="rounded-xl border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">
          {t('wallets.manage.network.empty')}
        </div>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{currentItem?.name}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>{t('wallets.manage.network.networkName')}</Label>
              <Input value={currentItem?.name ?? ''} disabled />
            </div>

            <div className="space-y-1.5">
              <Label>{t('wallets.manage.network.rpcUrl')}</Label>
              <div className="space-y-2">
                {(currentItem?.rpc ?? []).map((rpc) => (
                  <Input key={rpc} value={rpc} disabled className="font-mono text-xs" />
                ))}
                {(currentItem?.rpc ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('wallets.manage.network.noRpc')}</p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>{t('wallets.manage.network.chainId')}</Label>
              <Input value={currentItem?.chainId ?? ''} disabled />
            </div>

            <div className="space-y-1.5">
              <Label>{t('wallets.manage.network.symbol')}</Label>
              <Input value={currentItem?.coins[0]?.symbol ?? ''} disabled />
            </div>

            <div className="space-y-1.5">
              <Label>{t('wallets.manage.network.website')}</Label>
              <Input value={currentItem?.websiteUrl ?? ''} disabled />
            </div>

            <div className="space-y-1.5">
              <Label>{t('wallets.manage.network.blockchainExplorer')}</Label>
              <Input value={currentItem?.explorerUrl ?? ''} disabled />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t('common.close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default ManageNetwork