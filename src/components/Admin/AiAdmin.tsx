import React, { useCallback, useEffect, useState } from 'react'
import axios from '@/utils/http/axios'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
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
import { useSnackPresistStore } from '@/lib/store'
import UsageDashboard from '@/components/Ai/UsageDashboard'

const BILLING_CHAINS = [
  { id: 1, name: 'Bitcoin' },
  { id: 2, name: 'Litecoin' },
  { id: 3, name: 'XRP' },
  { id: 4, name: 'Bitcoin Cash' },
  { id: 5, name: 'Ethereum' },
  { id: 6, name: 'Tron' },
  { id: 7, name: 'Solana' },
  { id: 8, name: 'BSC' },
  { id: 9, name: 'Arbitrum' },
  { id: 10, name: 'Avalanche' },
  { id: 11, name: 'Polygon' },
  { id: 12, name: 'Base' },
  { id: 13, name: 'Optimism' },
  { id: 14, name: 'TON' },
  { id: 15, name: 'Arbitrum Nova' },
]

type PlatformSettings = {
  enabled: boolean
  baseUrl: string
  model: string
  hasApiKey: boolean
  apiKeyTail: string
  apiKeySource: string
  defaultMonthlyRequestLimit: number
  defaultMonthlyTokenLimit: number
  platformMonthlyRequestLimit: number
  platformMonthlyTokenLimit: number
  defaultPlanCode: string
  periodKey?: string
  usage?: { requests: number; tokens: number }
  billingEnabled?: boolean
  billingStoreId?: number | null
  billingChainId?: number
  billingNetwork?: number
  billingCrypto?: string
  billingCurrency?: string
  billingAddress?: string
  billingResolvedAddress?: string
  billingSource?: string
  billingConfigured?: boolean
  billingStoreAddresses?: string[]
  billingStore?: BillingStoreMatch | null
}

type BillingStoreMatch = {
  storeId: number
  name: string
  slug: string
  ownerEmail: string
  ownerUsername: string
}

type StoreRow = {
  storeId: number
  name: string
  slug: string
  ownerUserId: number
  ownerEmail: string
  ownerUsername: string
  enabled: boolean
  keyMode: string
  platformGranted: boolean
  monthlyRequestLimit: number
  monthlyTokenLimit: number
  planCode: string
  subscriptionSource?: string | null
  subscriptionExpiresAt?: string | null
  usage: { requests: number; tokens: number }
}

const AiAdmin = () => {
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore()
  const [forbidden, setForbidden] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState<PlatformSettings | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1')
  const [model, setModel] = useState('gpt-4o-mini')
  const [apiKey, setApiKey] = useState('')
  const [defaultRequestLimit, setDefaultRequestLimit] = useState('200')
  const [defaultTokenLimit, setDefaultTokenLimit] = useState('200000')
  const [platformRequestLimit, setPlatformRequestLimit] = useState('0')
  const [platformTokenLimit, setPlatformTokenLimit] = useState('0')
  const [q, setQ] = useState('')
  const [stores, setStores] = useState<StoreRow[]>([])
  const [storePage, setStorePage] = useState(1)
  const [storeTotal, setStoreTotal] = useState(0)
  const storePageSize = 20
  const [billingEnabled, setBillingEnabled] = useState(false)
  const [billingSaving, setBillingSaving] = useState(false)
  const [billingStoreId, setBillingStoreId] = useState('')
  const [billingStoreQuery, setBillingStoreQuery] = useState('')
  const [billingStoreMatches, setBillingStoreMatches] = useState<BillingStoreMatch[]>([])
  const [billingStore, setBillingStore] = useState<BillingStoreMatch | null>(null)
  const [billingSearching, setBillingSearching] = useState(false)
  const [billingChainId, setBillingChainId] = useState('6')
  const [billingNetwork, setBillingNetwork] = useState('1')
  const [billingCrypto, setBillingCrypto] = useState('USDT')
  const [billingCurrency, setBillingCurrency] = useState('USD')
  const [billingAddress, setBillingAddress] = useState('')
  const [billingResolvedAddress, setBillingResolvedAddress] = useState('')
  const [billingSource, setBillingSource] = useState('none')
  const [billingStoreAddresses, setBillingStoreAddresses] = useState<string[]>([])
  const [invoiceUrl, setInvoiceUrl] = useState('')
  const [issuing, setIssuing] = useState<number | null>(null)
  const [drafts, setDrafts] = useState<
    Record<number, { granted: boolean; requests: string; tokens: string; planCode: string }>
  >({})

  const notify = (severity: 'success' | 'error', message: string) => {
    setSnackSeverity(severity)
    setSnackMessage(message)
    setSnackOpen(true)
  }

  const loadSettings = useCallback(async () => {
    setLoading(true)
    try {
      const resp: any = await axios.get('/api/admin/ai/settings')
      if (resp?.result) {
        const data = resp.data as PlatformSettings
        setSettings(data)
        setEnabled(Boolean(data.enabled))
        setBaseUrl(data.baseUrl)
        setModel(data.model)
        setDefaultRequestLimit(String(data.defaultMonthlyRequestLimit ?? 200))
        setDefaultTokenLimit(String(data.defaultMonthlyTokenLimit ?? 200000))
        setPlatformRequestLimit(String(data.platformMonthlyRequestLimit ?? 0))
        setPlatformTokenLimit(String(data.platformMonthlyTokenLimit ?? 0))
        setBillingEnabled(Boolean(data.billingEnabled))
        setBillingStoreId(data.billingStoreId ? String(data.billingStoreId) : '')
        setBillingStore(data.billingStore || null)
        setBillingStoreQuery(data.billingStore?.ownerEmail || (data.billingStoreId ? String(data.billingStoreId) : ''))
        setBillingStoreMatches([])
        setBillingChainId(String(data.billingChainId || 6))
        setBillingNetwork(String(data.billingNetwork || 1))
        setBillingCrypto(data.billingCrypto || 'USDT')
        setBillingCurrency(data.billingCurrency || 'USD')
        setBillingAddress(data.billingAddress || data.billingResolvedAddress || '')
        setBillingResolvedAddress(data.billingResolvedAddress || data.billingAddress || '')
        setBillingSource(data.billingSource || 'none')
        setBillingStoreAddresses(data.billingStoreAddresses || [])
        setApiKey('')
        setForbidden(false)
      }
    } catch (e: any) {
      if (e?.response?.status === 401 || e?.response?.status === 403) setForbidden(true)
      else notify('error', e?.response?.data?.message || e?.message || 'Failed to load AI settings')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadStores = useCallback(async (query: string, page: number) => {
    try {
      const resp: any = await axios.get('/api/admin/ai/stores', { params: { q: query, page } })
      if (resp?.result) {
        const rows = (resp.data?.stores || []) as StoreRow[]
        setStores(rows)
        setStorePage(Number(resp.data?.page) || page)
        setStoreTotal(Number(resp.data?.total) || 0)
        setBillingEnabled(Boolean(resp.data?.billingEnabled))
        const next: typeof drafts = {}
        for (const row of rows) {
          next[row.storeId] = {
            granted: row.platformGranted,
            requests: String(row.monthlyRequestLimit || 0),
            tokens: String(row.monthlyTokenLimit || 0),
            planCode: row.planCode === 'pro' || row.planCode === 'starter' ? row.planCode : 'starter',
          }
        }
        setDrafts(next)
      }
    } catch (e: any) {
      if (e?.response?.status === 401 || e?.response?.status === 403) setForbidden(true)
    }
  }, [])

  useEffect(() => {
    void loadSettings()
    void loadStores('', 1)
  }, [loadSettings, loadStores])

  const saveSettings = async () => {
    setSaving(true)
    try {
      const resp: any = await axios.put('/api/admin/ai/settings', {
        enabled,
        base_url: baseUrl,
        model,
        api_key: apiKey || undefined,
        default_monthly_request_limit: Number(defaultRequestLimit) || 0,
        default_monthly_token_limit: Number(defaultTokenLimit) || 0,
        platform_monthly_request_limit: Number(platformRequestLimit) || 0,
        platform_monthly_token_limit: Number(platformTokenLimit) || 0,
      })
      if (resp?.result) {
        notify('success', 'Platform AI settings saved')
        await loadSettings()
      } else {
        notify('error', resp?.message || 'Failed to save')
      }
    } catch (e: any) {
      notify('error', e?.response?.data?.message || e?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const previewBillingAddresses = useCallback(async (storeIdOverride?: number) => {
    const storeId = Number(storeIdOverride || billingStoreId)
    if (!storeId) {
      setBillingStoreAddresses([])
      return
    }
    try {
      const resp: any = await axios.get('/api/admin/ai/settings', {
        params: {
          store_id: storeId,
          chain_id: Number(billingChainId) || 6,
          network: Number(billingNetwork) === 2 ? 2 : 1,
        },
      })
      if (resp?.result) {
        setBillingStoreAddresses(resp.data?.billingStoreAddresses || [])
        if (!billingAddress && resp.data?.billingResolvedAddress) {
          setBillingResolvedAddress(resp.data.billingResolvedAddress)
        }
      }
    } catch {
      setBillingStoreAddresses([])
    }
  }, [billingAddress, billingChainId, billingNetwork, billingStoreId])

  const selectBillingStore = (store: BillingStoreMatch) => {
    setBillingStore(store)
    setBillingStoreId(String(store.storeId))
    setBillingStoreQuery(store.ownerEmail || String(store.storeId))
    setBillingStoreMatches([])
    void previewBillingAddresses(store.storeId)
  }

  const searchBillingStores = async () => {
    const query = billingStoreQuery.trim()
    if (!query) {
      setBillingStore(null)
      setBillingStoreId('')
      setBillingStoreMatches([])
      setBillingStoreAddresses([])
      return
    }
    setBillingSearching(true)
    try {
      const resp: any = await axios.get('/api/admin/ai/stores', { params: { q: query, page: 1 } })
      const rows = ((resp?.data?.stores || []) as StoreRow[]).map((row) => ({
        storeId: row.storeId,
        name: row.name,
        slug: row.slug,
        ownerEmail: row.ownerEmail,
        ownerUsername: row.ownerUsername,
      }))
      setBillingStoreMatches(rows)
      if (rows.length === 1) {
        selectBillingStore(rows[0])
      } else if (!rows.length) {
        notify('error', 'No store matched that email or store id')
      }
    } catch (e: any) {
      if (e?.response?.status === 401 || e?.response?.status === 403) setForbidden(true)
      else notify('error', e?.response?.data?.message || e?.message || 'Failed to search stores')
    } finally {
      setBillingSearching(false)
    }
  }

  const saveBilling = async () => {
    setBillingSaving(true)
    try {
      let storeId = Number(billingStoreId) || 0
      const query = billingStoreQuery.trim()
      if (!storeId && query) {
        const lookup: any = await axios.get('/api/admin/ai/stores', { params: { q: query, page: 1 } })
        const rows = (lookup?.data?.stores || []) as StoreRow[]
        if (rows.length === 1) {
          storeId = rows[0].storeId
          selectBillingStore({
            storeId: rows[0].storeId,
            name: rows[0].name,
            slug: rows[0].slug,
            ownerEmail: rows[0].ownerEmail,
            ownerUsername: rows[0].ownerUsername,
          })
        } else if (rows.length > 1) {
          setBillingStoreMatches(
            rows.map((row) => ({
              storeId: row.storeId,
              name: row.name,
              slug: row.slug,
              ownerEmail: row.ownerEmail,
              ownerUsername: row.ownerUsername,
            }))
          )
          notify('error', 'Several stores matched. Pick one before saving.')
          return
        } else {
          notify('error', 'No store matched that email or store id')
          return
        }
      }
      const resp: any = await axios.put('/api/admin/ai/settings', {
        save_billing: true,
        billing_store_id: storeId,
        billing_chain_id: Number(billingChainId) || 6,
        billing_network: Number(billingNetwork) === 2 ? 2 : 1,
        billing_crypto: billingCrypto,
        billing_currency: billingCurrency,
        billing_address: billingAddress,
      })
      if (resp?.result) {
        notify('success', 'Billing payment settings saved')
        await loadSettings()
        await loadStores(q, storePage)
      } else {
        notify('error', resp?.message || 'Failed to save billing')
      }
    } catch (e: any) {
      notify('error', e?.response?.data?.message || e?.message || 'Failed to save billing')
    } finally {
      setBillingSaving(false)
    }
  }

  const saveStore = async (storeId: number) => {
    const draft = drafts[storeId]
    if (!draft) return
    try {
      const resp: any = await axios.put('/api/admin/ai/update_store', {
        store_id: storeId,
        platform_granted: draft.granted,
        monthly_request_limit: Number(draft.requests) || 0,
        monthly_token_limit: Number(draft.tokens) || 0,
        plan_code: draft.granted ? draft.planCode : 'none',
      })
      if (resp?.result) {
        notify('success', 'Store AI grant updated')
        await loadStores(q, storePage)
      } else {
        notify('error', resp?.message || 'Failed to update store')
      }
    } catch (e: any) {
      notify('error', e?.response?.data?.message || e?.message || 'Failed to update store')
    }
  }

  const issueInvoice = async (storeId: number, planCode: string) => {
    setIssuing(storeId)
    try {
      const resp: any = await axios.post('/api/admin/ai/create_invoice', {
        store_id: storeId,
        plan_code: planCode,
      })
      if (resp?.result && resp.data?.checkoutUrl) {
        setInvoiceUrl(resp.data.checkoutUrl)
        notify('success', `Invoice issued for store #${storeId}`)
      } else {
        notify('error', resp?.message || 'Could not issue invoice')
      }
    } catch (e: any) {
      notify('error', e?.response?.data?.message || e?.message || 'Could not issue invoice')
    } finally {
      setIssuing(null)
    }
  }

  if (forbidden) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <p className="text-sm text-muted-foreground">Platform administrator access required.</p>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Platform AI</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Provide a platform key, grant stores, and cap monthly usage. Hosted customers buy
          Starter or Pro on Pricing; you can also issue that invoice here.
        </p>
      </div>

      <div className="rounded-lg border p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <Label>Enable platform AI</Label>
            <p className="text-sm text-muted-foreground">
              Merchants can use the platform key only after a store is granted and they turn the
              assistant on.
            </p>
          </div>
          <Switch checked={enabled} onCheckedChange={setEnabled} />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Base URL</Label>
            <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Model</Label>
            <Input value={model} onChange={(e) => setModel(e.target.value)} />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>API key</Label>
            <Input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                settings?.hasApiKey
                  ? `Saved ${settings.apiKeyTail} (${settings.apiKeySource})`
                  : 'sk-...'
              }
            />
          </div>
          <div className="space-y-2">
            <Label>Default monthly requests / store (0 = unlimited)</Label>
            <Input value={defaultRequestLimit} onChange={(e) => setDefaultRequestLimit(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Default monthly tokens / store (0 = unlimited)</Label>
            <Input value={defaultTokenLimit} onChange={(e) => setDefaultTokenLimit(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Platform monthly request cap (0 = unlimited)</Label>
            <Input value={platformRequestLimit} onChange={(e) => setPlatformRequestLimit(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Platform monthly token cap (0 = unlimited)</Label>
            <Input value={platformTokenLimit} onChange={(e) => setPlatformTokenLimit(e.target.value)} />
          </div>
        </div>
        {settings?.usage && (
          <p className="text-sm text-muted-foreground">
            Period {settings.periodKey}: {settings.usage.requests} platform requests,{' '}
            {settings.usage.tokens} tokens. Default plan: {settings.defaultPlanCode}.
          </p>
        )}
        <Button type="button" onClick={() => void saveSettings()} disabled={saving || loading}>
          Save platform settings
        </Button>
      </div>

      <UsageDashboard endpoint="/api/admin/ai/usage" admin />

      <div className="rounded-lg border p-4 space-y-4">
        <div>
          <h2 className="text-lg font-medium">AI plan billing</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Pricing invoices pay this store and address. Search by owner email or store id, then
            save. After you save here, these values replace the env fallback. Leave the search empty
            and save to turn hosted billing off.
          </p>
        </div>
        <p className="text-sm text-muted-foreground">
          Status:{' '}
          {billingEnabled
            ? `enabled on store #${settings?.billingStoreId || billingStoreId || '—'}`
            : 'off — complimentary admin grants remain available'}
          {billingSource !== 'none' ? ` · source ${billingSource}` : ''}
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label>Billing store</Label>
            <div className="flex gap-2">
              <Input
                value={billingStoreQuery}
                onChange={(e) => {
                  setBillingStoreQuery(e.target.value)
                  setBillingStoreId('')
                  setBillingStore(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void searchBillingStores()
                  }
                }}
                placeholder="Owner email, store id, name, or slug"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => void searchBillingStores()}
                disabled={billingSearching || billingSaving || loading}
              >
                Search
              </Button>
            </div>
            {billingStore ? (
              <p className="text-xs text-muted-foreground">
                Selected #{billingStore.storeId} {billingStore.name}
                {billingStore.ownerEmail ? ` · ${billingStore.ownerEmail}` : ''}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Search by owner email or store id, then pick the store that receives plan payments.
              </p>
            )}
            {billingStoreMatches.length > 1 && (
              <div className="rounded-md border divide-y">
                {billingStoreMatches.map((store) => (
                  <button
                    key={store.storeId}
                    type="button"
                    className="flex w-full items-start justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted"
                    onClick={() => selectBillingStore(store)}
                  >
                    <span>
                      #{store.storeId} {store.name}
                      {store.slug ? ` · ${store.slug}` : ''}
                    </span>
                    <span className="text-muted-foreground">{store.ownerEmail || store.ownerUsername}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label>Chain</Label>
            <Select
              value={billingChainId}
              onValueChange={(value) => {
                setBillingChainId(value)
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BILLING_CHAINS.map((chain) => (
                  <SelectItem key={chain.id} value={String(chain.id)}>
                    {chain.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Network</Label>
            <Select value={billingNetwork} onValueChange={setBillingNetwork}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Mainnet</SelectItem>
                <SelectItem value="2">Testnet</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Crypto</Label>
            <Input value={billingCrypto} onChange={(e) => setBillingCrypto(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Currency</Label>
            <Input value={billingCurrency} onChange={(e) => setBillingCurrency(e.target.value)} />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Payment address</Label>
            <Input
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
              placeholder={billingResolvedAddress || 'Receive address for Pricing invoices'}
            />
            {billingResolvedAddress ? (
              <p className="text-xs text-muted-foreground">Currently used: {billingResolvedAddress}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Empty uses the billing store’s current payment address for the selected chain.
              </p>
            )}
          </div>
          {billingStoreAddresses.length > 0 && (
            <div className="space-y-2 md:col-span-2">
              <Label>Addresses on this store</Label>
              <Select
                value={billingStoreAddresses.includes(billingAddress) ? billingAddress : undefined}
                onValueChange={setBillingAddress}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pick a known store address" />
                </SelectTrigger>
                <SelectContent>
                  {billingStoreAddresses.map((address) => (
                    <SelectItem key={address} value={address}>
                      {address}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void previewBillingAddresses()}
            disabled={billingSaving || loading}
          >
            Load store addresses
          </Button>
          <Button type="button" onClick={() => void saveBilling()} disabled={billingSaving || loading}>
            Save billing
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex gap-2">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search store id, name, slug, or owner email"
          />
          <Button type="button" variant="outline" onClick={() => void loadStores(q, 1)}>
            Search
          </Button>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Store</TableHead>
              <TableHead>Owner email</TableHead>
              <TableHead>Grant</TableHead>
              <TableHead>Request cap</TableHead>
              <TableHead>Token cap</TableHead>
              <TableHead>Usage</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Invoice</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {stores.map((row) => {
              const draft = drafts[row.storeId]
              return (
                <TableRow key={row.storeId}>
                  <TableCell>
                    <div className="font-medium">{row.name}</div>
                    <div className="text-xs text-muted-foreground">#{row.storeId}</div>
                    {row.enabled ? <Badge variant="secondary">On</Badge> : <Badge variant="outline">Off</Badge>}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{row.ownerEmail || '—'}</div>
                    <div className="text-xs text-muted-foreground">
                      {row.ownerUsername ? `${row.ownerUsername} · ` : ''}user #{row.ownerUserId}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={Boolean(draft?.granted)}
                      onCheckedChange={(value) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [row.storeId]: { ...prev[row.storeId], granted: value },
                        }))
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      className="w-24"
                      value={draft?.requests ?? '0'}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [row.storeId]: { ...prev[row.storeId], requests: e.target.value },
                        }))
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      className="w-28"
                      value={draft?.tokens ?? '0'}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [row.storeId]: { ...prev[row.storeId], tokens: e.target.value },
                        }))
                      }
                    />
                  </TableCell>
                  <TableCell className="text-sm">
                    <div>{row.usage.requests} req / {row.usage.tokens} tok</div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{
                          width: `${
                            Number(draft?.requests) > 0
                              ? Math.min(100, Math.round((row.usage.requests / Number(draft?.requests)) * 100))
                              : 8
                          }%`,
                        }}
                      />
                    </div>
                  </TableCell>
                  <TableCell>
                    <select
                      className="h-9 rounded-md border bg-background px-2 text-sm"
                      value={draft?.planCode || 'starter'}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [row.storeId]: { ...prev[row.storeId], planCode: e.target.value },
                        }))
                      }
                    >
                      <option value="starter">starter</option>
                      <option value="pro">pro</option>
                    </select>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {row.subscriptionSource || row.planCode}
                      {row.subscriptionExpiresAt
                        ? ` · ${new Date(row.subscriptionExpiresAt).toLocaleDateString()}`
                        : ''}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!billingEnabled || issuing === row.storeId}
                        onClick={() => void issueInvoice(row.storeId, draft?.planCode || 'starter')}
                      >
                        Issue invoice
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Button type="button" size="sm" onClick={() => void saveStore(row.storeId)}>
                      Save
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        {invoiceUrl ? (
          <div className="rounded-md border p-3 text-sm">
            <p className="font-medium">Checkout link</p>
            <a className="break-all underline" href={invoiceUrl} target="_blank" rel="noreferrer">
              {invoiceUrl}
            </a>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => {
                void navigator.clipboard.writeText(invoiceUrl)
                notify('success', 'Checkout link copied')
              }}
            >
              Copy link
            </Button>
          </div>
        ) : null}
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <div>
            Total: <span className="font-medium text-foreground">{storeTotal}</span> stores
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={storePage <= 1}
              onClick={() => void loadStores(q, storePage - 1)}
            >
              Previous
            </Button>
            <span>
              Page {storePage} / {Math.max(1, Math.ceil(storeTotal / storePageSize))}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={storePage >= Math.max(1, Math.ceil(storeTotal / storePageSize))}
              onClick={() => void loadStores(q, storePage + 1)}
            >
              Next
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">Store caps of 0 inherit the platform default.</p>
      </div>
    </div>
  )
}

export default AiAdmin
