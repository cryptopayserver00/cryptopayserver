import { useEffect, useState } from 'react'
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
  const [enabled, setEnabled] = useState(false)
  const [depositMode, setDepositMode] = useState('fixed')
  const [platformFeeBps, setPlatformFeeBps] = useState('2000')
  const [platformAddress, setPlatformAddress] = useState('')
  const [allowBeforeRelease, setAllowBeforeRelease] = useState(false)
  const [requireAllowlist, setRequireAllowlist] = useState(false)
  const [beneficiaryAllowlist, setBeneficiaryAllowlist] = useState('')
  const [payoutsPaused, setPayoutsPaused] = useState(false)
  const [autoSweep, setAutoSweep] = useState(false)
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
      setFactoryAddress(String(response.data.create2FactoryAddress || ''))
      setImplementationAddress(String(response.data.create2ImplementationAddress || ''))
      setTreasuryAddress(String(response.data.create2TreasuryAddress || ''))
      setCreate2Configured(Boolean(response.data.create2Configured))
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (storeId && userId) void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, userId, network])

  const parseAllowlist = () =>
    beneficiaryAllowlist
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)

  const onSave = async () => {
    try {
      const feeBps = parseNumericInput(platformFeeBps)
      if (feeBps === null || feeBps < 0 || feeBps > 10000) {
        showSnack('error', 'Platform fee must be between 0 and 10000 bps')
        return
      }
      setSaving(true)
      const response: any = await axios.put(Http.update_escrow_setting, {
        store_id: storeId,
        user_id: userId,
        network: network === 'mainnet' ? 1 : 2,
        enabled: enabled ? 1 : 2,
        deposit_mode: depositMode,
        platform_fee_bps: feeBps,
        platform_address: platformAddress,
        allow_payout_before_release: allowBeforeRelease ? 1 : 2,
        require_beneficiary_allowlist: requireAllowlist ? 1 : 2,
        beneficiary_allowlist: parseAllowlist(),
        payouts_paused: payoutsPaused ? 1 : 2,
        auto_sweep: autoSweep ? 1 : 2,
        create2_factory_address: factoryAddress,
        create2_implementation_address: implementationAddress,
        create2_treasury_address: treasuryAddress,
      })
      if (response.result) {
        showSnack('success', 'Escrow settings updated')
        await load()
      } else {
        showSnack('error', response.message || 'Update failed')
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
          treasury_address: treasuryAddress || undefined,
        },
      })
      if (!response.result || !response.data?.plan) {
        showSnack('error', response.message || 'Could not build deployment plan')
        return
      }
      const plan = response.data.plan as DeployPlan
      const already = Boolean(response.data.alreadyConfigured || create2Configured)
      setDeployPlan(plan)
      setDeployWalletId(Number(response.data.walletId || 0))
      setAlreadyConfiguredOnPreview(already)
      setForceRedeploy(false)
      if (already) {
        showSnack(
          'error',
          'CREATE2 is already configured. Redeploy only if you intentionally want new contracts.'
        )
      } else if (plan.funding && !plan.funding.sufficient) {
        showSnack(
          'error',
          plan.funding.warning ||
            `Deployer TRX too low (have ${plan.funding.trxBalance}, recommend ≥ ${plan.funding.recommendedMinTrx}).`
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

      const accountPassword = await promptAccountPassword(
        'Enter your account password to deploy DepositReceiver + DepositFactory'
      )
      if (accountPassword === null) return

      const walletPassword = await promptWalletPasswordIfNeeded(deployWalletId)
      if (walletPassword === null) return

      if (alreadyConfiguredOnPreview && !forceRedeploy) {
        showSnack('error', 'Check “Force redeploy new contracts” to overwrite the existing factory.')
        return
      }

      // Two Nile contract creates + receipt polls often exceed the default 50s axios timeout.
      const response: any = await axios.post(
        Http.confirm_create2_deploy,
        {
          store_id: storeId,
          user_id: userId,
          network: networkId,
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
        showSnack('error', response.message || 'Deployment failed')
        return
      }

      const deployment = response.data?.deployment
      showSnack(
        'success',
        `Deployed factory ${deployment?.factoryAddress || ''} on ${deployPlan.networkLabel}`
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
  const networkLabel = networkId === 1 ? 'Mainnet' : 'Nile testnet'
  const allowlistCount = parseAllowlist().length

  if (loading) {
    return (
      <div className="flex min-h-[240px] items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading escrow settings…
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-24">
      <GuideChecklist
        guideId="settings-escrow"
        storeId={storeId}
        title="Escrow & CREATE2 guide"
        description="Recommended Nile path before mainnet. Mark steps as you complete them."
        steps={[
          {
            id: 'enable',
            title: 'Enable escrow and set fee split',
            description: 'Choose platform fee bps and platform address; optionally require beneficiary allowlist.',
            done: enabled,
            markable: true,
          },
          {
            id: 'deposit-mode',
            title: 'Pick fixed vs CREATE2 deposits',
            description: 'CREATE2 gives per-invoice addresses; needs factory deploy on this network.',
            markable: true,
          },
          {
            id: 'create2-deploy',
            title: 'Preview + deploy CREATE2 contracts (testnet first)',
            description: 'Use Preview deploy, fund deployer with TRX/energy, then confirm. Force redeploy only when upgrading bytecode.',
            done: create2Configured,
            markable: true,
          },
          {
            id: 'smoke',
            title: 'Smoke-test one invoice',
            description: 'Create a tiny invoice → pay → release or Broadcast CREATE2 sweep.',
            href: '/payments/invoices',
            markable: true,
          },
          {
            id: 'multisig',
            title: 'Optional: Tron multisig treasury',
            description: 'If treasury uses Account Permission, configure Payout → Multisig and use Propose/Sign/Broadcast on the invoice.',
            href: '/settings?tab=payoutprocessors',
            markable: true,
          },
        ]}
      />

      <div className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Escrow</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Hold settled funds until confirmation, then split platform and beneficiary payouts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={enabled ? 'default' : 'secondary'} className="gap-1 font-normal">
            {enabled ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Shield className="h-3.5 w-3.5" />
            )}
            {enabled ? 'Escrow on' : 'Escrow off'}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {depositMode === 'create2' ? 'CREATE2 deposits' : 'Fixed deposits'}
          </Badge>
          <Badge variant="outline" className="font-normal">
            {platformPercent}% / {beneficiaryPercent}% split
          </Badge>
          {payoutsPaused ? (
            <Badge variant="destructive" className="gap-1 font-normal">
              <PauseCircle className="h-3.5 w-3.5" />
              Payouts paused
            </Badge>
          ) : null}
          {depositMode === 'create2' && !create2Configured ? (
            <Badge
              variant="outline"
              className="gap-1 border-amber-500/50 text-amber-700 dark:text-amber-400 font-normal"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Factory incomplete
            </Badge>
          ) : null}
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Hold & split</CardTitle>
          <CardDescription>
            Core escrow behavior after an invoice settles.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <SettingSwitchRow
            id="escrow-enabled"
            label="Enable escrow"
            description="Settled invoices move to Held and wait for release or refund."
            checked={enabled}
            onCheckedChange={setEnabled}
          />

          <div className="space-y-2">
            <Label htmlFor="deposit-mode">Deposit mode</Label>
            <Select value={depositMode} onValueChange={setDepositMode}>
              <SelectTrigger id="deposit-mode" className="w-full sm:max-w-md">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="fixed">Fixed store address</SelectItem>
                <SelectItem value="create2">CREATE2 per invoice (Tron)</SelectItem>
              </SelectContent>
            </Select>
            {depositMode === 'create2' && !create2Configured ? (
              <p className="text-sm text-amber-700 dark:text-amber-400">
                Factory addresses are incomplete — deploy below or paste them manually.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {depositMode === 'create2'
                  ? 'Each invoice gets a deterministic deposit address from DepositFactory.'
                  : 'Invoices reuse the store payment address.'}
              </p>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <div className="space-y-2 flex-1">
                <Label htmlFor="platform-fee">Platform fee (basis points)</Label>
                <NumericInput
                  id="platform-fee"
                  className="sm:max-w-[200px]"
                  value={platformFeeBps}
                  onValueChange={setPlatformFeeBps}
                  maxDecimals={0}
                />
              </div>
              <p className="pb-2 text-sm tabular-nums text-muted-foreground">
                {clampedBps} bps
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
                  <p className="text-xs text-muted-foreground">Platform</p>
                  <p className="font-medium tabular-nums">{platformPercent}%</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Beneficiary</p>
                  <p className="font-medium tabular-nums">{beneficiaryPercent}%</p>
                </div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">2000 bps = 20% platform / 80% beneficiary.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="platform-address">Platform payout address</Label>
            <Input
              id="platform-address"
              value={platformAddress}
              onChange={(e) => setPlatformAddress(e.target.value)}
              placeholder="Receives the platform share on release"
              className="font-mono text-sm"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Beneficiaries & policy</CardTitle>
          <CardDescription>
            Restrict school addresses and when funds may leave Held.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <SettingSwitchRow
            id="require-allowlist"
            label="Require beneficiary allowlist"
            description="Invoice create and escrow release must use a listed address."
            checked={requireAllowlist}
            onCheckedChange={setRequireAllowlist}
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="beneficiary-allowlist">Beneficiary allowlist</Label>
              <span className="text-xs text-muted-foreground">
                {allowlistCount} address{allowlistCount === 1 ? '' : 'es'}
              </span>
            </div>
            <Textarea
              id="beneficiary-allowlist"
              value={beneficiaryAllowlist}
              onChange={(e) => setBeneficiaryAllowlist(e.target.value)}
              placeholder={'TSchool1…\nTSchool2…'}
              className="min-h-[96px] font-mono text-sm"
            />
            <p className="text-xs text-muted-foreground">
              One address per line, or comma-separated.
            </p>
          </div>

          <SettingSwitchRow
            id="allow-before-release"
            label="Allow payouts before release"
            description="Keep off when Held funds must stay frozen until booking confirmation."
            checked={allowBeforeRelease}
            onCheckedChange={setAllowBeforeRelease}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Safety</CardTitle>
          <CardDescription>Operational freeze without disabling invoice holds.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <SettingSwitchRow
            id="payouts-paused"
            label="Emergency pause escrow payouts"
            description="Blocks release and platform / beneficiary / refund payout sends until cleared."
            checked={payoutsPaused}
            onCheckedChange={setPayoutsPaused}
            tone="danger"
          />
          <SettingSwitchRow
            id="auto-sweep"
            label="Auto-sweep CREATE2 deposits"
            description="Cron broadcasts deployDeposit + sweepToken when treasury equals the store Tron payment wallet. Leave off for multisig treasury — use Propose multisig sweep on the invoice instead."
            checked={autoSweep}
            onCheckedChange={setAutoSweep}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">CREATE2 factory</CardTitle>
          <CardDescription>
            Deploy DepositReceiver + DepositFactory on {networkLabel}, or paste existing addresses.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-3 rounded-lg border border-dashed bg-muted/15 p-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              Guided deploy signs two contract creations from your store Tron payment address.
              Review the plan, then confirm with account and wallet passwords.
              {create2Configured
                ? ' Factory is already saved — redeploy only when you need a new stack.'
                : ''}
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
                    Preparing…
                  </>
                ) : create2Configured ? (
                  `Preview redeploy on ${networkLabel}`
                ) : (
                  `Preview deploy on ${networkLabel}`
                )}
              </Button>
              <div className="flex items-center gap-2">
                <Switch
                  checked={enableCreate2AfterDeploy}
                  onCheckedChange={setEnableCreate2AfterDeploy}
                  id="enable-create2-after"
                />
                <Label htmlFor="enable-create2-after" className="font-normal text-sm">
                  Switch to CREATE2 after success
                </Label>
              </div>
            </div>
          </div>

          <Separator />

          <div className="grid gap-4">
            <div className="space-y-2">
              <Label htmlFor="factory-address">Factory address</Label>
              <Input
                id="factory-address"
                value={factoryAddress}
                onChange={(e) => setFactoryAddress(e.target.value)}
                placeholder="DepositFactory"
                className="font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="implementation-address">Implementation address</Label>
              <Input
                id="implementation-address"
                value={implementationAddress}
                onChange={(e) => setImplementationAddress(e.target.value)}
                placeholder="DepositReceiver implementation"
                className="font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="treasury-address">Treasury address</Label>
              <Input
                id="treasury-address"
                value={treasuryAddress}
                onChange={(e) => setTreasuryAddress(e.target.value)}
                placeholder="Authorized to sweep deposits (defaults to deployer)"
                className="font-mono text-sm"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-1 border-t bg-background/95 px-1 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            Saves hold, policy, pause, and CREATE2 addresses together.
          </p>
          <Button onClick={onSave} disabled={saving} className="sm:min-w-[160px]">
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : (
              'Save escrow settings'
            )}
          </Button>
        </div>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm CREATE2 deployment</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm text-muted-foreground">
                {deployPlan ? (
                  <>
                    <p>
                      Network: <span className="text-foreground">{deployPlan.networkLabel}</span>
                    </p>
                    <p>
                      Deployer:{' '}
                      <span className="break-all font-mono text-foreground">
                        {deployPlan.deployerAddress}
                      </span>
                    </p>
                    <p>
                      Treasury:{' '}
                      <span className="break-all font-mono text-foreground">
                        {deployPlan.treasuryAddress}
                      </span>
                    </p>
                    <ul className="list-disc space-y-1 pl-5">
                      {deployPlan.contracts.map((c) => (
                        <li key={c.name}>
                          {c.name} — {c.role} ({c.bytecodeBytes} bytes)
                        </li>
                      ))}
                    </ul>
                    <p>Fee limit per deploy: {deployPlan.feeLimitSun.toLocaleString()} sun</p>
                    {deployPlan.funding ? (
                      <p
                        className={
                          deployPlan.funding.sufficient
                            ? 'text-foreground'
                            : 'font-medium text-amber-700 dark:text-amber-400'
                        }
                      >
                        Deployer balance: {deployPlan.funding.trxBalance} TRX
                        {!deployPlan.funding.sufficient
                          ? ` (recommend ≥ ${deployPlan.funding.recommendedMinTrx} TRX)`
                          : ''}
                      </p>
                    ) : null}
                    {alreadyConfiguredOnPreview ? (
                      <div className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-300">
                        <p className="font-medium">
                          CREATE2 addresses are already saved for this store.
                        </p>
                        <p>
                          Redeploying creates a new factory and does not migrate old invoice deposit
                          addresses. Existing held invoices still use the previous factory.
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <Switch
                            id="force-redeploy"
                            checked={forceRedeploy}
                            onCheckedChange={setForceRedeploy}
                          />
                          <Label htmlFor="force-redeploy" className="font-normal text-sm">
                            Force redeploy new contracts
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
                  <p>Loading plan…</p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deploying}>Cancel</AlertDialogCancel>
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
                ? 'Deploying…'
                : alreadyConfiguredOnPreview
                  ? 'Redeploy factory'
                  : deployPlan?.funding && !deployPlan.funding.sufficient
                    ? 'Deploy anyway'
                    : 'Confirm & deploy'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default Escrow
