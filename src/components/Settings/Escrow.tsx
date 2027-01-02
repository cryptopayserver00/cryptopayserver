import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, CheckCircle2, Loader2, PauseCircle, Shield } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumericInput } from '@/components/ui/numeric-input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
} from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { promptAccountPassword, promptWalletPasswordIfNeeded } from '@/utils/wallet-password'
import { useShallow } from 'zustand/react/shallow'
import { cn } from '@/lib/utils'
import { parseNumericInput, parseNumericInputOr, toNumericInputValue } from '@/utils/number'
import { GuideChecklist } from '@/components/Guide/GuideChecklist'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { FindChainNamesByChains } from '@/utils/web3'
import {
  CPS_PAYMENT_CHAINS,
  cpsChainNetworkLabel,
  depositSchemeForChain,
  nativeTickerForChain,
  needsCreate2Factory,
} from '@/lib/escrow/chain-capabilities'
import { isTronChain } from '@/lib/create2/supported'
import { AuditBadge } from '@/components/Security/AuditBadge'
import {
  CONTRACTS_PAGE_PATH,
  cpsContractsForChain,
  resolveAuditStatus,
} from '@/lib/contracts/catalog'

type DeployPlan = {
  networkLabel: string
  deployerAddress: string
  treasuryAddress: string
  feeLimitSun: number
  contracts: Array<{ name: string; role: string; bytecodeBytes: number }>
  notes: string[]
  funding?: {
    trxBalance: string
    recommendedMinTrx: number
    sufficient: boolean
    warning: string | null
  }
}

function SettingSwitchRow(props: {
  id: string
  label: string
  description: string
  checked: boolean
  onCheckedChange: (value: boolean) => void
  tone?: 'default' | 'danger'
}) {
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-4 rounded-lg border px-4 py-3',
        props.tone === 'danger' && props.checked
          ? 'border-destructive/40 bg-destructive/5'
          : 'border-border/80 bg-muted/20'
      )}
    >
      <div className="min-w-0 space-y-1">
        <Label htmlFor={props.id} className="text-sm font-medium leading-none">
          {props.label}
        </Label>
        <p className="text-sm text-muted-foreground leading-relaxed">{props.description}</p>
      </div>
      <Switch
        id={props.id}
        checked={props.checked}
        onCheckedChange={props.onCheckedChange}
        className="mt-0.5 shrink-0"
      />
    </div>
  )
}

const Escrow = () => {
  const { t } = useTranslation()
  const [enabled, setEnabled] = useState(false)
  const [depositMode, setDepositMode] = useState('fixed')
  const [platformFeeBps, setPlatformFeeBps] = useState('2000')
  const [platformAddress, setPlatformAddress] = useState('')
  const [allowBeforeRelease, setAllowBeforeRelease] = useState(false)
  const [requireAllowlist, setRequireAllowlist] = useState(false)
  const [beneficiaryAllowlist, setBeneficiaryAllowlist] = useState('')
  const [payoutsPaused, setPayoutsPaused] = useState(false)
  const [autoSweep, setAutoSweep] = useState(false)
  const [requireApiReason, setRequireApiReason] = useState(false)
  const [shareReceipts, setShareReceipts] = useState(false)
  const [receiptKeyId, setReceiptKeyId] = useState('')
  const [factoryAddress, setFactoryAddress] = useState('')
  const [implementationAddress, setImplementationAddress] = useState('')
  const [treasuryAddress, setTreasuryAddress] = useState('')
  const [create2Configured, setCreate2Configured] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [deployPlan, setDeployPlan] = useState<DeployPlan | null>(null)
  const [deployWalletId, setDeployWalletId] = useState<number>(0)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [deploying, setDeploying] = useState(false)
  const [enableCreate2AfterDeploy, setEnableCreate2AfterDeploy] = useState(true)
  const [forceRedeploy, setForceRedeploy] = useState(false)
  const [alreadyConfiguredOnPreview, setAlreadyConfiguredOnPreview] = useState(false)
  const [create2Chain, setCreate2Chain] = useState<CHAINS>(CHAINS.TRON)
  const [needsFactoryDeploy, setNeedsFactoryDeploy] = useState(true)
  const [depositScheme, setDepositScheme] = useState<string | null>('create2')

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

  const showSnack = (severity: 'success' | 'error', message: string) => {
    setSnackSeverity(severity)
    setSnackMessage(message)
    setSnackOpen(true)
  }

  const load = async () => {
    try {
      setLoading(true)
      const response: any = await axios.get(Http.find_escrow_setting, {
        params: {
          store_id: storeId,
          user_id: userId,
          network: network === 'mainnet' ? 1 : 2,
          chain_id: create2Chain,
        },
      })
      if (!response.result || !response.data) return
      setEnabled(response.data.enabled === 1)
      setDepositMode(response.data.depositMode || 'fixed')
      setPlatformFeeBps(toNumericInputValue(response.data.platformFeeBps ?? 2000))
      setPlatformAddress(String(response.data.platformAddress || ''))
      setAllowBeforeRelease(response.data.allowPayoutBeforeRelease === 1)
      setRequireAllowlist(response.data.requireBeneficiaryAllowlist === 1)
      setBeneficiaryAllowlist(
        Array.isArray(response.data.beneficiaryAllowlist)
          ? response.data.beneficiaryAllowlist.join('\n')
          : ''
      )
      setPayoutsPaused(response.data.payoutsPaused === 1)
      setAutoSweep(response.data.autoSweep === 1)
      setRequireApiReason(response.data.requireApiReason === 1)
      setShareReceipts(response.data.shareReceiptsOnCheckout === 1)
      setReceiptKeyId(String(response.data.receiptKeyId || ''))
      setFactoryAddress(String(response.data.create2FactoryAddress || ''))
      setImplementationAddress(String(response.data.create2ImplementationAddress || ''))
      setTreasuryAddress(String(response.data.create2TreasuryAddress || ''))
      setCreate2Configured(Boolean(response.data.create2Configured))
      setNeedsFactoryDeploy(
        response.data.needsFactoryDeploy == null
          ? needsCreate2Factory(create2Chain)
          : Boolean(response.data.needsFactoryDeploy)
      )
      setDepositScheme(
        response.data.depositScheme || depositSchemeForChain(create2Chain)
      )
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (storeId && userId) void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, userId, network, create2Chain])

  const parseAllowlist = () =>
    beneficiaryAllowlist
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)

  const onSave = async () => {
    try {
      const feeBps = parseNumericInput(platformFeeBps)
      if (feeBps === null || feeBps < 0 || feeBps > 10000) {
        showSnack('error', t('settings.escrow.snacks.platformFeeInvalid'))
        return
      }
      setSaving(true)
      const response: any = await axios.put(Http.update_escrow_setting, {
        store_id: storeId,
        user_id: userId,
        network: network === 'mainnet' ? 1 : 2,
        chain_id: create2Chain,
        enabled: enabled ? 1 : 2,
        deposit_mode: depositMode,
        platform_fee_bps: feeBps,
        platform_address: platformAddress,
        allow_payout_before_release: allowBeforeRelease ? 1 : 2,
        require_beneficiary_allowlist: requireAllowlist ? 1 : 2,
        beneficiary_allowlist: parseAllowlist(),
        payouts_paused: payoutsPaused ? 1 : 2,
        auto_sweep: autoSweep ? 1 : 2,
        require_api_reason: requireApiReason ? 1 : 2,
        share_receipts_on_checkout: shareReceipts ? 1 : 2,
        create2_factory_address: factoryAddress,
        create2_implementation_address: implementationAddress,
        create2_treasury_address: treasuryAddress,
      })
      if (response.result) {
        showSnack('success', t('settings.escrow.snacks.updated'))
        await load()
      } else {
        showSnack('error', response.message || t('settings.escrow.snacks.updateFailed'))
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const networkId = network === 'mainnet' ? 1 : 2

  const onPreviewDeploy = async () => {
    try {
      setPreviewLoading(true)
      const response: any = await axios.get(Http.preview_create2_deploy, {
        params: {
          store_id: storeId,
          user_id: userId,
          network: networkId,
          chain_id: create2Chain,
          treasury_address: treasuryAddress || undefined,
        },
      })
      if (!response.result || !response.data?.plan) {
        showSnack('error', response.message || t('settings.escrow.snacks.planFailed'))
        return
      }
      const plan = response.data.plan as DeployPlan
      const already = Boolean(response.data.alreadyConfigured || create2Configured)
      setDeployPlan(plan)
      setDeployWalletId(Number(response.data.walletId || 0))
      setAlreadyConfiguredOnPreview(already)
      setForceRedeploy(false)
      if (already) {
        showSnack('error', t('settings.escrow.snacks.alreadyConfigured'))
      } else if (plan.funding && !plan.funding.sufficient) {
        showSnack(
          'error',
          plan.funding.warning ||
            t('settings.escrow.snacks.nativeTooLow', {
              symbol: nativeTickerForChain(create2Chain),
              balance: plan.funding.trxBalance,
              min: plan.funding.recommendedMinTrx,
            })
        )
      }
      setConfirmOpen(true)
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
    } finally {
      setPreviewLoading(false)
    }
  }

  const onConfirmDeploy = async () => {
    try {
      if (!deployPlan || !deployWalletId) return
      setDeploying(true)

      const accountPassword = await promptAccountPassword(t('settings.escrow.snacks.accountPasswordPrompt'))
      if (accountPassword === null) return

      const walletPassword = await promptWalletPasswordIfNeeded(deployWalletId)
      if (walletPassword === null) return

      if (alreadyConfiguredOnPreview && !forceRedeploy) {
        showSnack('error', t('settings.escrow.snacks.forceRedeployRequired'))
        return
      }

      // Two Nile contract creates + receipt polls often exceed the default 50s axios timeout.
      const response: any = await axios.post(
        Http.confirm_create2_deploy,
        {
          store_id: storeId,
          user_id: userId,
          network: networkId,
          chain_id: create2Chain,
          confirm: true,
          treasury_address: deployPlan.treasuryAddress,
          enable_create2_mode: enableCreate2AfterDeploy,
          force_redeploy: forceRedeploy ? 1 : 2,
          account_password: accountPassword,
          wallet_password: walletPassword,
        },
        { timeout: 180_000 }
      )

      if (!response.result) {
        showSnack('error', response.message || t('settings.escrow.snacks.deploymentFailed'))
        return
      }

      const deployment = response.data?.deployment
      showSnack(
        'success',
        t('settings.escrow.snacks.deployedSuccess', {
          address: deployment?.factoryAddress || '',
          network: deployPlan.networkLabel,
        })
      )
      setConfirmOpen(false)
      setDeployPlan(null)
      await load()
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
    } finally {
      setDeploying(false)
    }
  }

  const clampedBps = Math.max(0, Math.min(10000, parseNumericInputOr(platformFeeBps, 0)))
  const platformPercent = (clampedBps / 100).toFixed(clampedBps % 100 === 0 ? 0 : 2)
  const beneficiaryPercent = ((10000 - clampedBps) / 100).toFixed(
    (10000 - clampedBps) % 100 === 0 ? 0 : 2
  )
  const chainName = FindChainNamesByChains(create2Chain) || String(create2Chain)
  const nativeTicker = nativeTickerForChain(create2Chain)
  const tronFactory = isTronChain(create2Chain)
  const networkLabel = cpsChainNetworkLabel({
    chainId: create2Chain,
    network: networkId,
    chainName,
    mainnetLabel: t('settings.escrow.network.mainnet'),
    testnetLabel: t('settings.escrow.network.testnet'),
  })
  const selectedDepositScheme = depositSchemeForChain(create2Chain)
  const chainHint =
    selectedDepositScheme === 'hd'
      ? t('settings.escrow.create2.chainHintHd', { chainName })
      : selectedDepositScheme === 'xrp_tag'
        ? t('settings.escrow.create2.chainHintXrp')
        : t('settings.escrow.create2.chainHintFactory', { chainName, networkLabel })
  const allowlistCount = parseAllowlist().length

  if (loading) {
    return (
      <div className="flex min-h-[240px] items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        {t('settings.escrow.loading')}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-24">
      <GuideChecklist
        guideId="settings-escrow"
        storeId={storeId}
        title={t('settings.escrow.guide.title')}
        description={t('settings.escrow.guide.description')}
        steps={[
          {
            id: 'enable',
            title: t('settings.escrow.guide.steps.enable.title'),
            description: t('settings.escrow.guide.steps.enable.description'),
            done: enabled,
            markable: true,
          },
          {
            id: 'deposit-mode',
            title: t('settings.escrow.guide.steps.depositMode.title'),
            description: t('settings.escrow.guide.steps.depositMode.description'),
            markable: true,
          },
          {
            id: 'create2-deploy',
            title: t('settings.escrow.guide.steps.create2Deploy.title'),
            description: t('settings.escrow.guide.steps.create2Deploy.description'),
            done: create2Configured,
            markable: true,
          },
          {
            id: 'smoke',
            title: t('settings.escrow.guide.steps.smoke.title'),
            description: t('settings.escrow.guide.steps.smoke.description'),
            href: '/payments/invoices',
            markable: true,
          },
          {
            id: 'multisig',
            title: t('settings.escrow.guide.steps.multisig.title'),
            description: t('settings.escrow.guide.steps.multisig.description'),
            href: '/settings?tab=payoutprocessors',
            markable: true,
          },
        ]}
      />

      <div className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{t('settings.escrow.header.title')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('settings.escrow.header.description')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={enabled ? 'default' : 'secondary'} className="gap-1 font-normal">
            {enabled ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Shield className="h-3.5 w-3.5" />
            )}
            {enabled ? t('settings.escrow.badges.escrowOn') : t('settings.escrow.badges.escrowOff')}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {depositMode === 'create2'
              ? t('settings.escrow.badges.create2Deposits')
              : t('settings.escrow.badges.fixedDeposits')}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {t('settings.escrow.badges.split', {
              platform: platformPercent,
              beneficiary: beneficiaryPercent,
            })}
          </Badge>
          {payoutsPaused ? (
            <Badge variant="destructive" className="gap-1 font-normal">
              <PauseCircle className="h-3.5 w-3.5" />
              {t('settings.escrow.badges.payoutsPaused')}
            </Badge>
          ) : null}
          {depositMode === 'create2' && needsFactoryDeploy && !create2Configured ? (
            <Badge
              variant="outline"
              className="gap-1 border-amber-500/50 text-amber-700 dark:text-amber-400 font-normal"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {t('settings.escrow.badges.factoryIncomplete')}
            </Badge>
          ) : null}
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">{t('settings.escrow.cards.holdSplit.title')}</CardTitle>
          <CardDescription>{t('settings.escrow.cards.holdSplit.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <SettingSwitchRow
            id="escrow-enabled"
            label={t('settings.escrow.switches.enableEscrow.label')}
            description={t('settings.escrow.switches.enableEscrow.description')}
            checked={enabled}
            onCheckedChange={setEnabled}
          />

          <div className="space-y-2">
            <Label htmlFor="deposit-mode">{t('settings.escrow.depositMode.label')}</Label>
            <Select value={depositMode} onValueChange={setDepositMode}>
              <SelectTrigger id="deposit-mode" className="w-full sm:max-w-md">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="fixed">{t('settings.escrow.depositMode.fixed')}</SelectItem>
                <SelectItem value="create2">{t('settings.escrow.depositMode.create2')}</SelectItem>
              </SelectContent>
            </Select>
            {depositMode === 'create2' && needsFactoryDeploy && !create2Configured ? (
              <p className="text-sm text-amber-700 dark:text-amber-400">
                {t('settings.escrow.depositMode.factoryIncompleteWarning')}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {depositMode === 'create2'
                  ? depositScheme === 'hd'
                    ? t('settings.escrow.depositMode.hdHint')
                    : depositScheme === 'xrp_tag'
                      ? t('settings.escrow.depositMode.xrpHint')
                      : t('settings.escrow.depositMode.create2Hint')
                  : t('settings.escrow.depositMode.fixedHint')}
              </p>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <div className="space-y-2 flex-1">
                <Label htmlFor="platform-fee">{t('settings.escrow.platformFee.label')}</Label>
                <NumericInput
                  id="platform-fee"
                  className="sm:max-w-[200px]"
                  value={platformFeeBps}
                  onValueChange={setPlatformFeeBps}
                  maxDecimals={0}
                />
              </div>
              <p className="pb-2 text-sm tabular-nums text-muted-foreground">
                {t('settings.escrow.platformFee.bps', { count: clampedBps })}
              </p>
            </div>

            <div className="overflow-hidden rounded-lg border">
              <div className="flex h-2.5 w-full">
                <div
                  className="bg-emerald-600 transition-[width]"
                  style={{ width: `${clampedBps / 100}%` }}
                />
                <div
                  className="bg-sky-500/80 transition-[width]"
                  style={{ width: `${(10000 - clampedBps) / 100}%` }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 px-3 py-2.5 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">{t('settings.escrow.platformFee.platform')}</p>
                  <p className="font-medium tabular-nums">{platformPercent}%</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">
                    {t('settings.escrow.platformFee.beneficiary')}
                  </p>
                  <p className="font-medium tabular-nums">{beneficiaryPercent}%</p>
                </div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{t('settings.escrow.platformFee.exampleHint')}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="platform-address">{t('settings.escrow.platformAddress.label')}</Label>
            <Input
              id="platform-address"
              value={platformAddress}
              onChange={(e) => setPlatformAddress(e.target.value)}
              placeholder={t('settings.escrow.platformAddress.placeholder')}
              className="font-mono text-sm"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">{t('settings.escrow.cards.beneficiaries.title')}</CardTitle>
          <CardDescription>{t('settings.escrow.cards.beneficiaries.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <SettingSwitchRow
            id="require-allowlist"
            label={t('settings.escrow.switches.requireAllowlist.label')}
            description={t('settings.escrow.switches.requireAllowlist.description')}
            checked={requireAllowlist}
            onCheckedChange={setRequireAllowlist}
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="beneficiary-allowlist">{t('settings.escrow.allowlist.label')}</Label>
              <span className="text-xs text-muted-foreground">
                {t('settings.escrow.allowlist.count', { count: allowlistCount })}
              </span>
            </div>
            <Textarea
              id="beneficiary-allowlist"
              value={beneficiaryAllowlist}
              onChange={(e) => setBeneficiaryAllowlist(e.target.value)}
              placeholder={t('settings.escrow.allowlist.placeholder')}
              className="min-h-[96px] font-mono text-sm"
            />
            <p className="text-xs text-muted-foreground">{t('settings.escrow.allowlist.hint')}</p>
          </div>

          <SettingSwitchRow
            id="allow-before-release"
            label={t('settings.escrow.switches.allowBeforeRelease.label')}
            description={t('settings.escrow.switches.allowBeforeRelease.description')}
            checked={allowBeforeRelease}
            onCheckedChange={setAllowBeforeRelease}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">{t('settings.escrow.cards.safety.title')}</CardTitle>
          <CardDescription>{t('settings.escrow.cards.safety.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <SettingSwitchRow
            id="payouts-paused"
            label={t('settings.escrow.switches.payoutsPaused.label')}
            description={t('settings.escrow.switches.payoutsPaused.description')}
            checked={payoutsPaused}
            onCheckedChange={setPayoutsPaused}
            tone="danger"
          />
          <SettingSwitchRow
            id="auto-sweep"
            label={t('settings.escrow.switches.autoSweep.label')}
            description={t('settings.escrow.switches.autoSweep.description')}
            checked={autoSweep}
            onCheckedChange={setAutoSweep}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">{t('escrowReceipt.settings.title')}</CardTitle>
          <CardDescription>{t('escrowReceipt.settings.description')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <SettingSwitchRow
            id="share-receipts"
            label={t('escrowReceipt.settings.shareLabel')}
            description={t('escrowReceipt.settings.shareDesc')}
            checked={shareReceipts}
            onCheckedChange={setShareReceipts}
          />
          <SettingSwitchRow
            id="require-api-reason"
            label={t('escrowReceipt.settings.requireLabel')}
            description={t('escrowReceipt.settings.requireDesc')}
            checked={requireApiReason}
            onCheckedChange={setRequireApiReason}
          />
          <div className="space-y-1 rounded-lg border px-4 py-3">
            <p className="text-sm font-medium">{t('escrowReceipt.keyId')}</p>
            {receiptKeyId ? (
              <p className="break-all font-mono text-xs">{receiptKeyId}</p>
            ) : (
              <p className="text-sm text-muted-foreground">{t('escrowReceipt.settings.noKey')}</p>
            )}
            <p className="text-sm text-muted-foreground leading-relaxed">
              {t('escrowReceipt.settings.keyHint')}{' '}
              <a href="/receipts" target="_blank" rel="noreferrer" className="text-primary hover:underline">
                {t('escrowReceipt.checkTitle')}
              </a>
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">
            {needsFactoryDeploy
              ? t('settings.escrow.cards.create2Factory.title')
              : t('settings.escrow.cards.perInvoice.title')}
          </CardTitle>
          <CardDescription>
            {needsFactoryDeploy
              ? t('settings.escrow.cards.create2Factory.description', { networkLabel })
              : t('settings.escrow.cards.perInvoice.description')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>{t('settings.escrow.create2.chainLabel')}</Label>
            <Select
              value={String(create2Chain)}
              onValueChange={(value) => setCreate2Chain(Number(value) as CHAINS)}
            >
              <SelectTrigger className="w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CPS_PAYMENT_CHAINS.map((chain) => (
                  <SelectItem key={chain} value={String(chain)}>
                    {FindChainNamesByChains(chain)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="max-w-full break-words text-xs leading-relaxed text-muted-foreground">
              {chainHint}
            </p>
          </div>
          {needsFactoryDeploy ? (
            <div className="space-y-3 rounded-lg border bg-muted/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{t('settings.escrow.create2.contractsTitle')}</p>
                <a
                  href={CONTRACTS_PAGE_PATH}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-primary hover:underline"
                >
                  {t('settings.escrow.create2.viewContracts')}
                </a>
              </div>
              <div className="space-y-2">
                {cpsContractsForChain(create2Chain).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <a
                      href={`/security/contracts/${entry.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium hover:underline"
                    >
                      {entry.name}
                    </a>
                    <AuditBadge status={resolveAuditStatus(entry)} />
                  </div>
                ))}
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t('settings.escrow.create2.contractsHint')}
              </p>
            </div>
          ) : null}
          {needsFactoryDeploy ? (
          <>
          <div className="space-y-3 rounded-lg border border-dashed bg-muted/15 p-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              {t('settings.escrow.create2.deployIntro')}
              {create2Configured ? t('settings.escrow.create2.deployIntroConfiguredSuffix') : ''}
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                variant="secondary"
                onClick={onPreviewDeploy}
                disabled={previewLoading || deploying}
              >
                {previewLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {t('settings.escrow.create2.preparing')}
                  </>
                ) : create2Configured ? (
                  t('settings.escrow.create2.previewRedeploy', { networkLabel })
                ) : (
                  t('settings.escrow.create2.previewDeploy', { networkLabel })
                )}
              </Button>
              <div className="flex items-center gap-2">
                <Switch
                  checked={enableCreate2AfterDeploy}
                  onCheckedChange={setEnableCreate2AfterDeploy}
                  id="enable-create2-after"
                />
                <Label htmlFor="enable-create2-after" className="font-normal text-sm">
                  {t('settings.escrow.create2.enableAfterSuccess')}
                </Label>
              </div>
            </div>
          </div>

          <Separator />

          <div className="grid gap-4">
            <div className="space-y-2">
              <Label htmlFor="factory-address">{t('settings.escrow.create2.factoryAddress')}</Label>
              <Input
                id="factory-address"
                value={factoryAddress}
                onChange={(e) => setFactoryAddress(e.target.value)}
                placeholder={t('settings.escrow.create2.factoryPlaceholder')}
                className="font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="implementation-address">
                {t('settings.escrow.create2.implementationAddress')}
              </Label>
              <Input
                id="implementation-address"
                value={implementationAddress}
                onChange={(e) => setImplementationAddress(e.target.value)}
                placeholder={t('settings.escrow.create2.implementationPlaceholder')}
                className="font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="treasury-address">{t('settings.escrow.create2.treasuryAddress')}</Label>
              <Input
                id="treasury-address"
                value={treasuryAddress}
                onChange={(e) => setTreasuryAddress(e.target.value)}
                placeholder={t('settings.escrow.create2.treasuryPlaceholder')}
                className="font-mono text-sm"
              />
            </div>
          </div>
          </>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="treasury-address">{t('settings.escrow.create2.treasuryAddress')}</Label>
              <Input
                id="treasury-address"
                value={treasuryAddress}
                onChange={(e) => setTreasuryAddress(e.target.value)}
                placeholder={t('settings.escrow.create2.hdTreasuryPlaceholder')}
                className="font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground">
                {depositScheme === 'xrp_tag'
                  ? t('settings.escrow.depositMode.xrpHint')
                  : t('settings.escrow.depositMode.hdHint')}
              </p>
              {!create2Configured ? (
                <p className="text-sm text-amber-700 dark:text-amber-400">
                  {t('settings.escrow.depositMode.walletRequiredWarning')}
                </p>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-1 border-t bg-background/95 px-1 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">{t('settings.escrow.footer.hint')}</p>
          <Button onClick={onSave} disabled={saving} className="sm:min-w-[160px]">
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t('settings.escrow.footer.saving')}
              </>
            ) : (
              t('settings.escrow.footer.save')
            )}
          </Button>
        </div>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('settings.escrow.deployDialog.title')}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm text-muted-foreground">
                {deployPlan ? (
                  <>
                    <p>
                      {t('settings.escrow.deployDialog.network')}{' '}
                      <span className="text-foreground">{deployPlan.networkLabel}</span>
                    </p>
                    <p>
                      {t('settings.escrow.deployDialog.deployer')}{' '}
                      <span className="break-all font-mono text-foreground">
                        {deployPlan.deployerAddress}
                      </span>
                    </p>
                    <p>
                      {t('settings.escrow.deployDialog.treasury')}{' '}
                      <span className="break-all font-mono text-foreground">
                        {deployPlan.treasuryAddress}
                      </span>
                    </p>
                    <ul className="list-disc space-y-1 pl-5">
                      {deployPlan.contracts.map((c) => (
                        <li key={c.name}>
                          {t('settings.escrow.deployDialog.contractLine', {
                            name: c.name,
                            role: c.role,
                            bytes: c.bytecodeBytes,
                          })}
                        </li>
                      ))}
                    </ul>
                    {tronFactory && deployPlan.feeLimitSun > 0 ? (
                      <p>
                        {t('settings.escrow.deployDialog.feeLimit', {
                          sun: deployPlan.feeLimitSun.toLocaleString(),
                        })}
                      </p>
                    ) : null}
                    {deployPlan.funding ? (
                      <p
                        className={
                          deployPlan.funding.sufficient
                            ? 'text-foreground'
                            : 'font-medium text-amber-700 dark:text-amber-400'
                        }
                      >
                        {deployPlan.funding.sufficient
                          ? t('settings.escrow.deployDialog.deployerBalance', {
                              balance: deployPlan.funding.trxBalance,
                              symbol: nativeTicker,
                            })
                          : t('settings.escrow.deployDialog.deployerBalanceLow', {
                              balance: deployPlan.funding.trxBalance,
                              min: deployPlan.funding.recommendedMinTrx,
                              symbol: nativeTicker,
                            })}
                      </p>
                    ) : null}
                    {alreadyConfiguredOnPreview ? (
                      <div className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-300">
                        <p className="font-medium">{t('settings.escrow.deployDialog.alreadySavedTitle')}</p>
                        <p>{t('settings.escrow.deployDialog.alreadySavedBody')}</p>
                        <div className="flex items-center gap-2 pt-1">
                          <Switch
                            id="force-redeploy"
                            checked={forceRedeploy}
                            onCheckedChange={setForceRedeploy}
                          />
                          <Label htmlFor="force-redeploy" className="font-normal text-sm">
                            {t('settings.escrow.deployDialog.forceRedeploy')}
                          </Label>
                        </div>
                      </div>
                    ) : null}
                    <ul className="list-disc space-y-1 pl-5">
                      {deployPlan.notes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p>{t('settings.escrow.deployDialog.loadingPlan')}</p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deploying}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void onConfirmDeploy()
              }}
              disabled={
                deploying ||
                !deployPlan ||
                (alreadyConfiguredOnPreview && !forceRedeploy)
              }
            >
              {deploying
                ? t('settings.escrow.deployDialog.deploying')
                : alreadyConfiguredOnPreview
                  ? t('settings.escrow.deployDialog.redeployFactory')
                  : deployPlan?.funding && !deployPlan.funding.sufficient
                    ? t('settings.escrow.deployDialog.deployAnyway')
                    : t('settings.escrow.deployDialog.confirmDeploy')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default Escrow
