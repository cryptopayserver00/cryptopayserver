import { useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, Info, PlugZap, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'
import { LoadingBlock } from '@/components/Common/LoadingBlock'

type OrderLink = {
  id: number
  shopifyOrderId: string
  shopifyOrderName?: string
  invoiceOrderId: string
  amount: number
  currency: string
  checkoutUrl: string
  linkStatus: number
  createdAt: string
}

export const Shopify = () => {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [registering, setRegistering] = useState(false)
  const [copied, setCopied] = useState(false)

  const [id, setId] = useState(0)
  const [shopName, setShopName] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [apiSecret, setApiSecret] = useState('')
  const [adminApiAccessToken, setAdminApiAccessToken] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [defaultChainId, setDefaultChainId] = useState('1')
  const [defaultCrypto, setDefaultCrypto] = useState('BTC')
  const [webhookUrl, setWebhookUrl] = useState('')
  const [hasApiSecret, setHasApiSecret] = useState(false)
  const [hasAdminToken, setHasAdminToken] = useState(false)
  const [orderLinks, setOrderLinks] = useState<OrderLink[]>([])

  const { userId, network } = useUserPresistStore(
    useShallow((state) => ({ userId: state.userId, network: state.network }))
  )
  const { storeId } = useStorePresistStore(useShallow((state) => ({ storeId: state.storeId })))
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const isMainnet = network === 'mainnet'

  const loadLinks = async () => {
    if (!storeId) return
    try {
      const response: any = await axios.get(Http.find_shopify_order_links, {
        params: { user_id: userId, store_id: storeId },
      })
      if (response.result) setOrderLinks(response.data || [])
    } catch (e) {
      console.error(e)
    }
  }

  const init = async () => {
    try {
      setLoading(true)
      if (!storeId) return
      const response: any = await axios.get(Http.find_shopify_setting, {
        params: { user_id: userId, store_id: storeId },
      })
      if (response.result && response.data) {
        setId(response.data.id)
        setShopName(response.data.shopName || '')
        setEnabled(response.data.enabled !== 2)
        setDefaultChainId(String(response.data.defaultChainId || 1))
        setDefaultCrypto(response.data.defaultCrypto || 'BTC')
        setWebhookUrl(response.data.webhookUrl || '')
        setHasApiSecret(Boolean(response.data.hasApiSecret || response.data.hasApiKey))
        setHasAdminToken(Boolean(response.data.hasAdminApiAccessToken))
        setApiKey('')
        setApiSecret('')
        setAdminApiAccessToken('')
      } else {
        setId(0)
        setWebhookUrl(response.data?.webhookUrl || '')
      }
      await loadLinks()
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    init()
  }, [userId, storeId])

  const onClickSave = async () => {
    try {
      if (!shopName.trim()) {
        setSnackSeverity('error')
        setSnackMessage('Shop name is required')
        setSnackOpen(true)
        return
      }

      const rotatingSecrets =
        id === 0 ||
        Boolean(apiSecret && !apiSecret.startsWith('•')) ||
        Boolean(adminApiAccessToken && !adminApiAccessToken.startsWith('•')) ||
        Boolean(apiKey && !apiKey.startsWith('•'))

      let accountPassword = ''
      if (rotatingSecrets) {
        const { promptAccountPassword } = await import('@/utils/wallet-password')
        const entered = await promptAccountPassword(
          'Enter your account password to save Shopify credentials'
        )
        if (entered === null) return
        accountPassword = entered
      }

      setSaving(true)
      const payload = {
        shop_name: shopName.trim(),
        enabled: enabled ? 1 : 2,
        default_chain_id: Number(defaultChainId) || 1,
        default_network: isMainnet ? 1 : 2,
        default_crypto: defaultCrypto.trim() || 'BTC',
        ...(apiKey ? { api_key: apiKey } : {}),
        ...(apiSecret ? { api_secret: apiSecret } : {}),
        ...(adminApiAccessToken ? { admin_api_access_token: adminApiAccessToken } : {}),
        ...(accountPassword ? { account_password: accountPassword } : {}),
      }

      const response: any =
        id === 0
          ? await axios.post(Http.create_shopify_setting, {
              user_id: userId,
              store_id: storeId,
              ...payload,
              api_secret: apiSecret || apiKey,
              admin_api_access_token: adminApiAccessToken,
              account_password: accountPassword,
            })
          : await axios.put(Http.update_shopify_setting, { id, ...payload })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(id === 0 ? 'Shopify connected' : 'Settings updated')
        setSnackOpen(true)
        await init()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Save failed')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setSaving(false)
    }
  }

  const onClickTest = async () => {
    if (!id) return
    try {
      setTesting(true)
      const response: any = await axios.post(Http.test_shopify_connection, { id })
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(
          `Connected to ${response.data?.shopName || shopName} (${response.data?.currency || '—'})`
        )
        setSnackOpen(true)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Connection failed')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setTesting(false)
    }
  }

  const onClickRegisterWebhooks = async () => {
    if (!id) return
    try {
      const { promptAccountPassword } = await import('@/utils/wallet-password')
      const accountPassword = await promptAccountPassword(
        'Enter your account password to register Shopify webhooks'
      )
      if (accountPassword === null) return

      setRegistering(true)
      const response: any = await axios.post(Http.register_shopify_webhooks, {
        id,
        account_password: accountPassword,
      })
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(response.message || 'Webhook registered')
        setSnackOpen(true)
        if (response.data?.callbackUrl) setWebhookUrl(response.data.callbackUrl)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Webhook registration failed')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setRegistering(false)
    }
  }

  const copyWebhook = async () => {
    if (!webhookUrl) return
    await navigator.clipboard.writeText(webhookUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-10">
        <LoadingBlock label="Loading Shopify…" />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">Shopify</h1>
            <Badge variant={isMainnet ? 'default' : 'secondary'}>
              {isMainnet ? 'Mainnet' : 'Testnet'}
            </Badge>
            {id > 0 && (
              <Badge variant={enabled ? 'default' : 'outline'}>
                {enabled ? 'Enabled' : 'Disabled'}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Connect a Custom App, register the orders webhook, and CryptoPay will create checkout
            invoices and mark Shopify orders paid when crypto settles.
          </p>
        </div>
      </div>

      <Alert>
        <Info className="h-4 w-4" />
        <AlertTitle>Setup</AlertTitle>
        <AlertDescription className="space-y-1 text-sm leading-relaxed">
          <p>1. In Shopify Admin → Settings → Apps → Develop apps, create a Custom App.</p>
          <p>
            2. Grant Admin API scopes: <code>read_orders</code>, <code>write_orders</code>,{' '}
            <code>read_products</code> (optional).
          </p>
          <p>3. Install the app, copy the Admin API access token and API secret key.</p>
          <p>4. Save here, test connection, then register the webhook (HTTPS public URL required).</p>
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Credentials</CardTitle>
          <CardDescription>
            Secrets are encrypted at rest and never returned to the browser after save.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="shop-name">Shop name</Label>
            <div className="flex overflow-hidden rounded-md border shadow-sm focus-within:ring-2 focus-within:ring-ring">
              <span className="inline-flex items-center border-r bg-muted px-3 text-sm text-muted-foreground">
                https://
              </span>
              <Input
                id="shop-name"
                className="rounded-none border-0 shadow-none focus-visible:ring-0"
                placeholder="your-shop"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
              />
              <span className="inline-flex items-center border-l bg-muted px-3 text-sm text-muted-foreground">
                .myshopify.com
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="admin-token">
              Admin API access token {hasAdminToken && id > 0 ? '(saved)' : ''}
            </Label>
            <Input
              id="admin-token"
              type="password"
              placeholder={id ? 'Leave blank to keep current token' : 'shpat_…'}
              value={adminApiAccessToken}
              onChange={(e) => setAdminApiAccessToken(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="api-secret">
              API secret key {hasApiSecret && id > 0 ? '(saved)' : ''}
            </Label>
            <Input
              id="api-secret"
              type="password"
              placeholder={id ? 'Leave blank to keep current secret' : 'Shopify Client Secret'}
              value={apiSecret}
              onChange={(e) => setApiSecret(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Used to verify <code>X-Shopify-Hmac-Sha256</code> on incoming webhooks.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="api-key">API key / Client ID (optional)</Label>
            <Input
              id="api-key"
              placeholder={id ? 'Leave blank to keep current' : 'Optional Client ID'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="default-chain">Default chain id</Label>
              <Input
                id="default-chain"
                value={defaultChainId}
                onChange={(e) => setDefaultChainId(e.target.value)}
                placeholder="1 = Bitcoin"
              />
              <p className="text-xs text-muted-foreground">CPS chain id (Bitcoin = 1).</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="default-crypto">Default crypto</Label>
              <Input
                id="default-crypto"
                value={defaultCrypto}
                onChange={(e) => setDefaultCrypto(e.target.value.toUpperCase())}
                placeholder="BTC"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Switch checked={enabled} onCheckedChange={setEnabled} />
            <span className="text-sm">{enabled ? 'Enabled' : 'Disabled'}</span>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              size="lg"
              className="bg-emerald-600 hover:bg-emerald-500"
              disabled={saving}
              onClick={onClickSave}
            >
              {saving ? 'Saving…' : id ? 'Save changes' : 'Connect Shopify'}
            </Button>
            {id > 0 && (
              <Button variant="outline" disabled={testing} onClick={onClickTest}>
                <PlugZap className="mr-2 h-4 w-4" />
                {testing ? 'Testing…' : 'Test connection'}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {id > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Webhook</CardTitle>
            <CardDescription>
              Topic <code>orders/create</code> → create a CryptoPay invoice and write the checkout
              link onto the Shopify order note.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input readOnly value={webhookUrl || 'Configure APP_BASE_URL to show webhook URL'} />
              <Button variant="outline" disabled={!webhookUrl} onClick={copyWebhook}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <Button disabled={registering || !webhookUrl} onClick={onClickRegisterWebhooks}>
              {registering ? 'Registering…' : 'Register orders/create webhook'}
            </Button>
          </CardContent>
        </Card>
      )}

      {id > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Recent order links</CardTitle>
              <CardDescription>Invoices created from Shopify orders.</CardDescription>
            </div>
            <Button variant="ghost" size="icon" onClick={loadLinks} aria-label="Refresh">
              <RefreshCw className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {orderLinks.length === 0 ? (
              <p className="text-sm text-muted-foreground">No linked orders yet.</p>
            ) : (
              orderLinks.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{row.shopifyOrderName || row.shopifyOrderId}</span>
                      <Badge variant={row.linkStatus === 2 ? 'default' : 'secondary'}>
                        {row.linkStatus === 2 ? 'Paid on Shopify' : 'Pending'}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {row.amount} {row.currency} · Invoice #{row.invoiceOrderId}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" asChild>
                    <a href={row.checkoutUrl} target="_blank" rel="noreferrer">
                      Checkout
                      <ExternalLink className="ml-1 h-3.5 w-3.5" />
                    </a>
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

export default Shopify
