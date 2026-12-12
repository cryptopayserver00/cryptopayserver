import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumericInput } from '@/components/ui/numeric-input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { CHAINS, COIN } from '@/packages/constants/blockchain'
import { FindChainNamesByChains } from '@/utils/web3'
import { parseNumericInput } from '@/utils/number'

interface DialogType {
  currency: string
  maxAmount?: number
  selectCoinItem: COIN
  openDialog: boolean
  setOpenDialog: (value: boolean) => void
  onClickCoin: (item: COIN, address: string, amount: number) => Promise<void>
}

export default function CreateFundsDialog(props: DialogType) {
  const { t } = useTranslation()
  const [address, setAddress] = useState('')
  const [amount, setAmount] = useState('')
  const [isClaiming, setIsClaiming] = useState(false)
  const maxAmount =
    props.maxAmount != null && Number.isFinite(props.maxAmount) ? Number(props.maxAmount) : undefined
  const amountNumber = parseNumericInput(amount)

  const handleClose = () => {
    setAddress('')
    setAmount('')
    props.setOpenDialog(false)
  }

  const chainName = FindChainNamesByChains(props.selectCoinItem?.chainId as CHAINS)

  return (
    <Dialog open={props.openDialog} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" />
            {t('dialogs.createFunds.title')}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div className="space-y-2">
            <Label htmlFor="claim-address">{t('dialogs.createFunds.address')}</Label>
            <div className="relative">
              <Input
                id="claim-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t('dialogs.createFunds.addressPlaceholder')}
                className="pr-24 font-mono text-sm"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
                {chainName}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="claim-amount">{t('dialogs.createFunds.amount')}</Label>
            <div className="relative">
              <NumericInput
                id="claim-amount"
                value={amount}
                onValueChange={setAmount}
                placeholder={t('dialogs.createFunds.amountPlaceholder')}
                className="pr-16"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
                {props.currency}
              </span>
            </div>
            {maxAmount != null && (
              <p className="text-xs text-muted-foreground">
                {t('dialogs.createFunds.available', {
                  amount: maxAmount,
                  currency: props.currency,
                })}
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={handleClose}>
            {t('common.close')}
          </Button>
          <Button
            disabled={
              isClaiming ||
              !address ||
              amountNumber == null ||
              amountNumber <= 0 ||
              (maxAmount != null && amountNumber > maxAmount + 1e-12)
            }
            onClick={async () => {
              try {
                if (amountNumber == null) return
                if (maxAmount != null && amountNumber > maxAmount + 1e-12) return
                setIsClaiming(true)
                await props.onClickCoin(props.selectCoinItem as COIN, address, amountNumber)
                handleClose()
              } finally {
                setIsClaiming(false)
              }
            }}
          >
            {isClaiming ? t('dialogs.createFunds.claiming') : t('dialogs.createFunds.claim')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
