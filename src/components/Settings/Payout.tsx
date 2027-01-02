import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumericInput } from '@/components/ui/numeric-input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { CHAINS } from '@/packages/constants/blockchain'
import { isEvmMultisigChain, isMultisigSupportedChain, isTronChain } from '@/lib/create2/supported'
import { AuditBadge } from '@/components/Security/AuditBadge'
import { findContract, resolveAuditStatus } from '@/lib/contracts/catalog'
import { multisigSchemeForChain } from '@/lib/escrow/chain-capabilities'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { FindChainNamesByChains } from '@/utils/web3'
import { useShallow } from 'zustand/react/shallow'
import { parseNumericInputOr, toNumericInputValue } from '@/utils/number'
import { promptAccountPassword, promptWalletPasswordIfNeeded } from '@/utils/wallet-password'
import { GuideChecklist } from '@/components/Guide/GuideChecklist'
import { useWalletReceiveOnly } from '@/hooks/useWalletReceiveOnly'
import { ReceiveOnlyHint } from '@/components/Wallet/ReceiveOnlyHint'

const Payout = () => {
  const { t } = useTranslation()
  const { receiveOnly } = useWalletReceiveOnly()
  const [id, setId] = useState<number>(0)
  const [isConfigure, setIsConfigure] = useState<boolean>(false)
  const [configureChain, setConfigureChain] = useState<CHAINS>(CHAINS.BITCOIN)
  const [showApprovePayoutProcess, setShowApprovePayoutProcess] = useState<boolean>(false)
  const [autoSend, setAutoSend] = useState<boolean>(false)
  const [interval, setInterval] = useState<string>('')
  const [feeBlockTarget, setFeeBlockTarget] = useState<string>('')
  const [threshold, setThreshold] = useState<string>('')
  const [payoutMode, setPayoutMode] = useState<'eoa' | 'multisig'>('eoa')
  const [multisigPermissionId, setMultisigPermissionId] = useState('2')
  const [multisigThreshold, setMultisigThreshold] = useState('2')
  const [multisigSigners, setMultisigSigners] = useState('')
  const [multisigSafeAddress, setMultisigSafeAddress] = useState('')
  const multisigSupported = isMultisigSupportedChain(configureChain)
  const evmMultisig = isEvmMultisigChain(configureChain)
  const tronMultisig = isTronChain(configureChain)
  const multisigScheme = multisigSchemeForChain(configureChain)
  const utxoMultisig = multisigScheme === 'utxo_p2wsh' || multisigScheme === 'utxo_p2sh'
  const bchMultisig = multisigScheme === 'utxo_p2sh'
  const xrpMultisig = multisigScheme === 'xrp_signerlist'
  const thresholdMultisig = multisigScheme === 'threshold'
  const treasuryMultisig = utxoMultisig || xrpMultisig || thresholdMultisig
  const multisigModeLabel = evmMultisig
    ? t('settings.payout.modeMultisigEvm')
    : tronMultisig
      ? t('settings.payout.modeMultisigTron')
      : bchMultisig
        ? t('settings.payout.modeMultisigBch')
        : utxoMultisig
        ? t('settings.payout.modeMultisigUtxo')
        : xrpMultisig
          ? t('settings.payout.modeMultisigXrp')
          : thresholdMultisig
            ? t('settings.payout.modeMultisigThreshold')
            : t('settings.payout.modeMultisig')
  const executionModeHint = !multisigSupported
    ? t('settings.payout.executionModeHintUnsupported')
    : evmMultisig
      ? t('settings.payout.executionModeHintEvm')
      : tronMultisig
        ? t('settings.payout.executionModeHintTron')
          : bchMultisig
            ? t('settings.payout.executionModeHintBch')
            : utxoMultisig
          ? t('settings.payout.executionModeHintUtxo')
          : xrpMultisig
            ? t('settings.payout.executionModeHintXrp')
            : t('settings.payout.executionModeHintThreshold')
  const signerPlaceholder = evmMultisig
    ? t('settings.payout.multisig.signerPlaceholderEvm')
    : tronMultisig
      ? t('settings.payout.multisig.signerPlaceholderTron')
      : utxoMultisig
        ? t('settings.payout.multisig.signerPlaceholderUtxo')
        : t('settings.payout.multisig.signerPlaceholderChain')

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )
  const { userId, network } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
      network: state.network,
    }))
  )
  const { storeId } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
    }))
  )

  const clearData = () => {
    setId(0)
    setConfigureChain(CHAINS.BITCOIN)
    setShowApprovePayoutProcess(false)
    setAutoSend(false)
    setInterval('')
    setFeeBlockTarget('')
    setThreshold('')
    setPayoutMode('eoa')
    setMultisigPermissionId('2')
    setMultisigThreshold('2')
    setMultisigSigners('')
    setMultisigSafeAddress('')
  }

  useEffect(() => {
    // Leaving configure mode when the global network toggles avoids editing the wrong row.
    setIsConfigure(false)
    clearData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [network])

  const onApplyXrpSignerList = async () => {
    try {
      const accountPassword = await promptAccountPassword(
        t('settings.payout.multisig.applyXrpSignerListPrompt')
      )
      if (!accountPassword) return
      let response: any = await axios.post(Http.apply_xrp_signer_list, {
        store_id: storeId,
        user_id: userId,
        network: network === 'mainnet' ? 1 : 2,
        account_password: accountPassword,
      })
      if (!response.result && response.data?.needsWalletPassword && response.data?.walletId) {
        const walletPassword = await promptWalletPasswordIfNeeded(Number(response.data.walletId))
        if (walletPassword === null) return
        response = await axios.post(Http.apply_xrp_signer_list, {
          store_id: storeId,
          user_id: userId,
          network: network === 'mainnet' ? 1 : 2,
          account_password: accountPassword,
          wallet_password: walletPassword,
        })
      }
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('settings.payout.multisig.applyXrpSignerListSuccess'))
        setSnackOpen(true)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('settings.payout.multisig.applyXrpSignerListFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    }
  }

  const onClickSave = async () => {
    try {
      if (!id) {
        return
      }

      const response: any = await axios.put(Http.update_payout_setting_by_id, {
        id: id,
        network: network === 'mainnet' ? 1 : 2,
        show_approve_payout_process: showApprovePayoutProcess ? 1 : 2,
        auto_send: autoSend && payoutMode === 'eoa' ? 1 : 2,
        interval: parseNumericInputOr(interval, 0),
        fee_block_target: parseNumericInputOr(feeBlockTarget, 0),
        threshold: parseNumericInputOr(threshold, 0),
        payout_mode: payoutMode,
        multisig_permission_id: parseNumericInputOr(multisigPermissionId, 0),
        multisig_threshold: parseNumericInputOr(multisigThreshold, 0),
        multisig_signers: multisigSigners
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        multisig_safe_address: multisigSafeAddress.trim(),
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('settings.shared.updatedSuccessfully'))
        setSnackOpen(true)

        setIsConfigure(false)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('settings.shared.updateFailedShort'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      clearData()
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {receiveOnly ? <ReceiveOnlyHint /> : null}
      <GuideChecklist
        guideId="settings-payout"
        storeId={storeId}
        title={t('settings.payout.guide.title')}
        description={t('settings.payout.guide.description')}
        steps={[
          {
            id: 'configure-chain',
            title: t('settings.payout.guide.steps.configureChain.title'),
            description: t('settings.payout.guide.steps.configureChain.description'),
            markable: true,
          },
          {
            id: 'eoa-or-multisig',
            title: t('settings.payout.guide.steps.eoaOrMultisig.title'),
            description: t('settings.payout.guide.steps.eoaOrMultisig.description'),
            markable: true,
            done: isConfigure && payoutMode === 'multisig',
          },
          {
            id: 'account-permission',
            title: t('settings.payout.guide.steps.accountPermission.title'),
            description: t('settings.payout.guide.steps.accountPermission.description'),
            markable: true,
          },
          {
            id: 'flow',
            title: t('settings.payout.guide.steps.flow.title'),
            description: t('settings.payout.guide.steps.flow.description'),
            href: '/payments/payouts',
            markable: true,
          },
        ]}
      />

      {!isConfigure ? (
        <div className="space-y-8">
          <div className="space-y-2">
            <h3 className="text-xl font-semibold tracking-tight text-foreground">
              {t('settings.payout.processorsTitle')}
            </h3>
            <p className="text-sm text-muted-foreground">{t('settings.payout.processorsIntro')}</p>
          </div>

          <div className="space-y-4">
            <h3 className="text-xl font-semibold tracking-tight text-foreground">
              {t('settings.payout.automatedSenderTitle')}
            </h3>

            <div className="pt-2">
              <StorePayoutTable
                setId={setId}
                setIsConfigure={setIsConfigure}
                setConfigureChain={setConfigureChain}
                setShowApprovePayoutProcess={setShowApprovePayoutProcess}
                setAutoSend={setAutoSend}
                setInterval={setInterval}
                setFeeBlockTarget={setFeeBlockTarget}
                setThreshold={setThreshold}
                setPayoutMode={setPayoutMode}
                setMultisigPermissionId={setMultisigPermissionId}
                setMultisigThreshold={setMultisigThreshold}
                setMultisigSigners={setMultisigSigners}
                setMultisigSafeAddress={setMultisigSafeAddress}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6 max-w-xl">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold tracking-tight text-foreground">
              {t('settings.payout.configureTitle', {
                chainName: FindChainNamesByChains(configureChain),
              })}
            </h3>
            <Button
              variant="outline"
              onClick={() => {
                clearData()
                setIsConfigure(false)
              }}
            >
              {t('settings.shared.back')}
            </Button>
          </div>

          <p className="text-sm text-muted-foreground">
            {t('settings.payout.scheduleHint', {
              chainName: FindChainNamesByChains(configureChain),
            })}
          </p>

          <div className="flex items-center space-x-3 pt-2">
            <Switch
              id="instant-payouts"
              checked={showApprovePayoutProcess}
              onCheckedChange={setShowApprovePayoutProcess}
            />
            <Label htmlFor="instant-payouts" className="cursor-pointer">
              {t('settings.payout.processApprovedInstantly')}
            </Label>
          </div>

          <div className="flex items-start space-x-3 pt-2">
            <Switch
              id="auto-send"
              checked={autoSend && payoutMode === 'eoa' && !receiveOnly}
              disabled={payoutMode !== 'eoa' || receiveOnly}
              onCheckedChange={setAutoSend}
              className="mt-0.5"
            />
            <div className="space-y-1">
              <Label htmlFor="auto-send" className="cursor-pointer">
                {t('settings.payout.eoaAutoSend')}
              </Label>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {receiveOnly
                  ? t('wallets.receiveOnly.hint')
                  : t('settings.payout.eoaAutoSendHint')}
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <Label htmlFor="interval">{t('settings.payout.interval')}</Label>
            <div className="relative w-64">
              <NumericInput
                id="interval"
                value={interval}
                onValueChange={setInterval}
                maxDecimals={0}
                className="pr-20"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
                {t('settings.shared.minutes')}
              </span>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <Label htmlFor="fee-block-target">{t('settings.payout.feeBlockTarget')}</Label>
            <div className="relative w-64">
              <NumericInput
                id="fee-block-target"
                value={feeBlockTarget}
                onValueChange={setFeeBlockTarget}
                maxDecimals={0}
                className="pr-16"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
                {t('settings.shared.blocks')}
              </span>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <Label htmlFor="threshold">{t('settings.payout.threshold')}</Label>
            <div className="relative w-64">
              <NumericInput
                id="threshold"
                value={threshold}
                onValueChange={setThreshold}
                maxDecimals={2}
                className="pr-14"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
                {t('settings.shared.usd')}
              </span>
            </div>
            <p className="text-xs text-muted-foreground pt-1">{t('settings.payout.thresholdHint')}</p>
          </div>

          <div className="space-y-2 pt-4">
            <Label>{t('settings.payout.executionMode')}</Label>
            <Select
              value={payoutMode}
              onValueChange={(v) => {
                const mode = v as 'eoa' | 'multisig'
                setPayoutMode(mode)
                if (mode !== 'eoa') setAutoSend(false)
              }}
            >
              <SelectTrigger className="w-80">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="eoa">{t('settings.payout.modeEoa')}</SelectItem>
                <SelectItem value="multisig" disabled={!multisigSupported}>
                  {multisigModeLabel}
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{executionModeHint}</p>
          </div>

          {payoutMode === 'multisig' && (
            <div className="space-y-4 rounded-md border p-4">
              {evmMultisig ? (
                <div className="space-y-2">
                  <Label>{t('settings.payout.multisig.safeAddress')}</Label>
                  <Input
                    value={multisigSafeAddress}
                    onChange={(e) => setMultisigSafeAddress(e.target.value)}
                    placeholder="0x…"
                  />
                  <p className="text-xs text-muted-foreground">
                    {t('settings.payout.multisig.safeAddressHint')}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <AuditBadge status={resolveAuditStatus(findContract('gnosis-safe')!)} />
                    <a
                      href="/security/contracts/gnosis-safe"
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-primary hover:underline"
                    >
                      {t('settings.payout.multisig.safeContractsLink')}
                    </a>
                  </div>
                </div>
              ) : treasuryMultisig ? (
                <div className="space-y-2">
                  <Label>{t('settings.payout.multisig.treasuryAddress')}</Label>
                  <Input
                    value={multisigSafeAddress}
                    onChange={(e) => setMultisigSafeAddress(e.target.value)}
                    placeholder={t('settings.payout.multisig.treasuryPlaceholder')}
                  />
                  <p className="text-xs text-muted-foreground">
                    {utxoMultisig
                      ? t(
                          bchMultisig
                            ? 'settings.payout.multisig.treasuryHintBch'
                            : 'settings.payout.multisig.treasuryHintUtxo'
                        )
                      : t('settings.payout.multisig.treasuryHint')}
                  </p>
                </div>
              ) : (
              <div className="space-y-2">
                <Label>{t('settings.payout.multisig.permissionId')}</Label>
                <NumericInput
                  className="w-64"
                  value={multisigPermissionId}
                  onValueChange={setMultisigPermissionId}
                  maxDecimals={0}
                />
                <p className="text-xs text-muted-foreground">
                  {t('settings.payout.multisig.permissionIdHint')}
                </p>
              </div>
              )}
              <div className="space-y-2">
                <Label>{t('settings.payout.multisig.signatureThreshold')}</Label>
                <NumericInput
                  className="w-64"
                  value={multisigThreshold}
                  onValueChange={setMultisigThreshold}
                  maxDecimals={0}
                />
              </div>
              <div className="space-y-2">
                <Label>{t('settings.payout.multisig.signerAddresses')}</Label>
                <Input
                  value={multisigSigners}
                  onChange={(e) => setMultisigSigners(e.target.value)}
                  placeholder={signerPlaceholder}
                />
                <p className="text-xs text-muted-foreground">
                  {t('settings.payout.multisig.signerHint')}
                </p>
              </div>
              {xrpMultisig ? (
                <div className="space-y-2">
                  <Button type="button" variant="outline" onClick={onApplyXrpSignerList}>
                    {t('settings.payout.multisig.applyXrpSignerList')}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    {t('settings.payout.multisig.applyXrpSignerListHint')}
                  </p>
                </div>
              ) : null}
            </div>
          )}

          <div className="pt-4">
            <Button
              size="lg"
              onClick={onClickSave}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-8"
            >
              {t('common.save')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export default Payout

interface TableType {
  setId: (value: number) => void
  setIsConfigure: (value: boolean) => void
  setConfigureChain: (value: CHAINS) => void
  setShowApprovePayoutProcess: (value: boolean) => void
  setAutoSend: (value: boolean) => void
  setInterval: (value: string) => void
  setFeeBlockTarget: (value: string) => void
  setThreshold: (value: string) => void
  setPayoutMode: (value: 'eoa' | 'multisig') => void
  setMultisigPermissionId: (value: string) => void
  setMultisigThreshold: (value: string) => void
  setMultisigSigners: (value: string) => void
  setMultisigSafeAddress: (value: string) => void
}

interface RowType {
  id: number
  pid: number
  chainId: CHAINS
  showApprovePayoutProcess: boolean
  autoSend: boolean
  interval: number
  feeBlockTarget: number
  threshold: number
  payoutMode: 'eoa' | 'multisig'
  multisigPermissionId: number
  multisigThreshold: number
  multisigSigners: string[]
  multisigSafeAddress: string
}

function StorePayoutTable(props: TableType) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<RowType[]>([])

  const { userId, network } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
      network: state.network,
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

  const onClickConfigure = (row: RowType) => {
    props.setId(row.pid)
    props.setConfigureChain(row.chainId)
    props.setShowApprovePayoutProcess(row.showApprovePayoutProcess)
    props.setAutoSend(row.autoSend)
    props.setInterval(toNumericInputValue(row.interval))
    props.setFeeBlockTarget(toNumericInputValue(row.feeBlockTarget))
    props.setThreshold(toNumericInputValue(row.threshold))
    props.setPayoutMode(row.payoutMode)
    props.setMultisigPermissionId(toNumericInputValue(row.multisigPermissionId))
    props.setMultisigThreshold(toNumericInputValue(row.multisigThreshold))
    props.setMultisigSigners(row.multisigSigners.join(', '))
    props.setMultisigSafeAddress(row.multisigSafeAddress || '')

    props.setIsConfigure(true)
  }

  const init = async (userId: number, storeId: number, network: string) => {
    try {
      const response: any = await axios.get(Http.find_payout_setting, {
        params: {
          user_id: userId,
          store_id: storeId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })

      if (response.result) {
        const rows: RowType[] = (response.data ?? []).map((item: any, index: number) => ({
          id: index + 1,
          pid: item.id,
          chainId: item.chainId,
          showApprovePayoutProcess: item.showApprovePayoutProcess === 1,
          autoSend: item.autoSend === 1,
          interval: item.interval,
          feeBlockTarget: item.feeBlockTarget,
          threshold: item.threshold,
          payoutMode: item.payoutMode === 'multisig' ? 'multisig' : 'eoa',
          multisigPermissionId: Number(item.multisigPermissionId ?? 2),
          multisigThreshold: Number(item.multisigThreshold ?? 2),
          multisigSigners: Array.isArray(item.multisigSigners) ? item.multisigSigners : [],
          multisigSafeAddress: String(item.multisigSafeAddress || ''),
        }))

        setRows(rows)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  useEffect(() => {
    init(userId, storeId, network)
  }, [userId, storeId, network])

  return (
    <div className="rounded-md border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('settings.shared.paymentMethod')}</TableHead>
            <TableHead>{t('settings.shared.mode')}</TableHead>
            <TableHead>{t('settings.shared.autoSend')}</TableHead>
            <TableHead className="text-right">{t('settings.shared.actions')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows && rows.length > 0 ? (
            rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{FindChainNamesByChains(row.chainId)}</TableCell>
                <TableCell className="uppercase text-muted-foreground">{row.payoutMode}</TableCell>
                <TableCell className="text-muted-foreground">
                  {row.autoSend && row.payoutMode === 'eoa'
                    ? t('settings.shared.on')
                    : t('settings.shared.off')}
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" onClick={() => onClickConfigure(row)}>
                    {t('settings.shared.configure')}
                  </Button>
                </TableCell>
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                {t('settings.shared.noRows')}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}
