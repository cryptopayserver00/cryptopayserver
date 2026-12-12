import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import { ChevronRight, PlugZap, WalletCards } from 'lucide-react'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import SendLightningAssetsDialog from '@/components/Dialog/SendLightningAssetsDialog'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import lightningPayReq from 'bolt11'
import { BtcToSatoshis } from '@/utils/number'
import { useShallow } from 'zustand/react/shallow'
import { LightningRowType } from '@/utils/types'
import { LoadingBlock } from '@/components/Common/LoadingBlock'

const CODE_SNIPPETS: Record<string, string> = {
  blinkMainnet:
    'type=blink;server=https://api.blink.sv/graphql;api-key=...;wallet-id=...',
  blinkTestnet:
    'type=blink;server=https://api.testing.blink.sv/graphql;api-key=...;wallet-id=...',
  clightning:
    'type=clightning;server=https://cln.example.com:3010/;rune=YuJqHOZLvCCiL0bY3mT75...',
  lnbits: 'type=lnbits;server=https://legend.lnbits.com;api-key=yourInvoiceOrAdminKey',
  lnd1: 'type=lnd;server=https://mylnd:8080/;macaroon=abef263adfe...',
  lnd2: 'type=lnd;server=https://mylnd:8080/;macaroon=abef263adfe...;certthumbprint=abef263adfe...',
  lndMacaroon: "xxd -p -c 256 /root/.lnd/data/chain/bitcoin/mainnet/invoice.macaroon | tr -d '\\n'",
  lndMacaroonTestnet:
    "xxd -p -c 256 /root/.lnd/data/chain/bitcoin/testnet/invoice.macaroon | tr -d '\\n'",
  lndThumbprint:
    "openssl x509 -noout -fingerprint -sha256 -in /root/.lnd/tls.cert | sed -e 's/.*=//;s/://g'",
  lndhub: 'type=lndhub;server=https://login:password@lndhub.io',
  lndhubUrl: 'lndhub://login:password@https://lndhub.io',
  opennodeMainnet: 'type=opennode;server=https://api.opennode.com;api-key=...',
  opennodeTestnet: 'type=opennode;server=https://dev-api.opennode.com;api-key=...',
}

const CodeBlock = ({ children }: { children: string }) => (
  <pre className="overflow-x-auto rounded-md border bg-muted px-3 py-2 text-xs leading-relaxed">
    {children}
  </pre>
)

function formatBtcBalance(balance: string | number): string {
  const n = Number(balance)
  if (!Number.isFinite(n)) return '0 BTC'
  if (n === 0) return '0 BTC'
  const fixed = n.toFixed(8).replace(/\.?0+$/, '')
  return `${fixed} BTC`
}

const Lightning = () => {
  const { t } = useTranslation()
  const [rows, setRows] = useState<LightningRowType[]>([])
  const [currentRow, setCurrentRow] = useState<LightningRowType>({
    id: 0,
    balance: '',
    text: '',
    kind: '',
    server: '',
    accessToken: '',
    refreshToken: '',
    enabled: false,
    showAmountSatoshis: false,
    showHopHint: false,
    showUnifyUrlAndQrcode: false,
    showLnurl: false,
    showLnurlClassicMode: false,
    showAllowPayeePassComment: false,
  })
  const [page, setPage] = useState<number>(1)
  const [text, setText] = useState<string>('')
  const [openDialog, setOpenDialog] = useState<boolean>(false)
  const [loading, setLoading] = useState(true)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)

  const { network, userId } = useUserPresistStore(
    useShallow((state) => ({
      network: state.network,
      userId: state.userId,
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

  const isMainnet = network === 'mainnet'
  const networkLabel = isMainnet ? t('plugins.mainnet') : t('plugins.testnet')
  const networkHint = useMemo(
    () =>
      isMainnet ? t('wallets.lightning.hintMainnet') : t('wallets.lightning.hintTestnet'),
    [isMainnet, t]
  )

  const onClickTestConnection = async () => {
    try {
      if (!text.trim()) {
        setSnackSeverity('error')
        setSnackMessage(t('wallets.lightning.snack.connectionRequired'))
        setSnackOpen(true)
        return
      }

      setTesting(true)
      const response: any = await axios.post(Http.test_connection, {
        network: isMainnet ? 1 : 2,
        store_id: storeId,
        text: text.trim(),
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('wallets.lightning.snack.testSucceeded'))
        setSnackOpen(true)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('wallets.lightning.snack.testFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setTesting(false)
    }
  }

  const onClickSave = async () => {
    try {
      if (!text.trim()) {
        setSnackSeverity('error')
        setSnackMessage(t('wallets.lightning.snack.connectionRequired'))
        setSnackOpen(true)
        return
      }

      const { promptAccountPassword } = await import('@/utils/wallet-password')
      const accountPassword = await promptAccountPassword(
        t('wallets.lightning.snack.accountPasswordSave')
      )
      if (accountPassword === null) return

      setSaving(true)
      const response: any = await axios.post(Http.create_lightning_network, {
        user_id: userId,
        network: isMainnet ? 1 : 2,
        store_id: storeId,
        text: text.trim(),
        account_password: accountPassword,
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('wallets.lightning.snack.savedSuccess'))
        setSnackOpen(true)
        await init(userId, storeId, network)
        setText('')
        setPage(2)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('wallets.lightning.snack.saveFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setSaving(false)
    }
  }

  const onClickSaveSetting = async () => {
    try {
      if (!currentRow?.id) return

      const response: any = await axios.put(Http.update_lightning_network_setting_by_id, {
        id: currentRow.id,
        enabled: currentRow.enabled ? 1 : 2,
        show_amount_satoshis: currentRow.showAmountSatoshis ? 1 : 2,
        show_hop_hint: currentRow.showHopHint ? 1 : 2,
        show_unify_url_and_qrcode: currentRow.showUnifyUrlAndQrcode ? 1 : 2,
        show_lnurl: currentRow.showLnurl ? 1 : 2,
        show_lnurl_classic_mode: currentRow.showLnurlClassicMode ? 1 : 2,
        show_allow_payee_pass_comment: currentRow.showAllowPayeePassComment ? 1 : 2,
      })

      if (response.result) {
        await init(userId, storeId, network)
        setPage(2)
        setSnackSeverity('success')
        setSnackMessage(t('wallets.lightning.snack.updatedSuccess'))
        setSnackOpen(true)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('wallets.lightning.snack.updateFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  async function init(userId: number, storeId: number, network: string) {
    try {
      setLoading(true)
      if (!storeId) {
        setRows([])
        setPage(1)
        return
      }

      const response: any = await axios.get(Http.find_lightning_network, {
        params: {
          user_id: userId,
          store_id: storeId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })

      if (response.result) {
        const nextRows: LightningRowType[] = (response.data ?? []).map((item: any) => ({
          id: item.id,
          balance: item.balance,
          text: item.text,
          kind: item.kind,
          server: item.server,
          accessToken: item.accessToken,
          refreshToken: item.refreshToken,
          enabled: item.enabled === 1,
          showAmountSatoshis: item.showAmountSatoshis === 1,
          showHopHint: item.showHopHint === 1,
          showUnifyUrlAndQrcode: item.showUnifyUrlAndQrcode === 1,
          showLnurl: item.showLnurl === 1,
          showLnurlClassicMode: item.showLnurlClassicMode === 1,
          showAllowPayeePassComment: item.showAllowPayeePassComment === 1,
        }))

        setRows(nextRows)
        if (nextRows.length > 0) {
          setCurrentRow(nextRows[0])
          setPage(2)
        } else {
          setPage(1)
        }
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    init(userId, storeId, network)
  }, [userId, storeId, network])

  const onClickSendLightningAssets = async (invoice: string) => {
    try {
      if (!currentRow?.id || !invoice) return

      const decodeInvoice = lightningPayReq.decode(invoice)
      if (decodeInvoice.satoshis == null) {
        setSnackSeverity('error')
        setSnackMessage(t('wallets.lightning.snack.noFixedAmount'))
        setSnackOpen(true)
        return
      }
      const balanceSats = BtcToSatoshis(String(currentRow?.balance ?? 0))
      if (!Number.isFinite(balanceSats) || balanceSats <= 0) {
        setSnackSeverity('error')
        setSnackMessage(t('wallets.lightning.snack.balanceReadFailed'))
        setSnackOpen(true)
        return
      }
      if (Number(decodeInvoice.satoshis) >= balanceSats) {
        setSnackSeverity('error')
        setSnackMessage(t('wallets.lightning.snack.insufficientBalance'))
        setSnackOpen(true)
        return
      }

      const { promptAccountPassword } = await import('@/utils/wallet-password')
      const accountPassword = await promptAccountPassword(
        t('wallets.lightning.snack.accountPasswordSend')
      )
      if (accountPassword === null) return

      const response: any = await axios.post(Http.send_lightning_network_transaction, {
        lightning_id: currentRow.id,
        invoice,
        account_password: accountPassword,
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('wallets.lightning.snack.sendSuccess'))
        setSnackOpen(true)
        await init(userId, storeId, network)
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || t('wallets.lightning.snack.sendFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10">
        <LoadingBlock label={t('wallets.lightning.loading')} />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">{t('wallets.lightning.title')}</h1>
            <Badge variant={isMainnet ? 'default' : 'secondary'}>{networkLabel}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{networkHint}</p>
        </div>
        {page !== 1 && (
          <Button variant="outline" onClick={() => setPage(1)}>
            {t('wallets.lightning.connectNode')}
          </Button>
        )}
      </div>

      {page === 1 && (
        <div className="space-y-8">
          <Card className="border-dashed p-6">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-md bg-muted p-2">
                <PlugZap className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <h2 className="text-lg font-semibold">{t('wallets.lightning.customNodeTitle')}</h2>
                  <p className="text-sm text-muted-foreground">
                    {t('wallets.lightning.customNodeDesc', { network: networkLabel })}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ln-connection">{t('wallets.lightning.connectionString')}</Label>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Input
                      id="ln-connection"
                      placeholder="type=...;server=...;"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      className="font-mono text-sm"
                    />
                    <Button
                      variant="outline"
                      className="sm:w-[180px]"
                      disabled={testing}
                      onClick={onClickTestConnection}
                    >
                      {testing ? t('wallets.lightning.testing') : t('wallets.lightning.testConnection')}
                    </Button>
                  </div>
                </div>
                <Button
                  size="lg"
                  className="bg-emerald-600 hover:bg-emerald-500"
                  disabled={saving}
                  onClick={onClickSave}
                >
                  {saving ? t('wallets.lightning.saving') : t('wallets.lightning.saveConnection')}
                </Button>
              </div>
            </div>
          </Card>

          <div>
            <p className="font-medium">{t('wallets.lightning.supportedBackends')}</p>
            <Accordion type="single" collapsible className="mt-3">
              <AccordionItem value="blink">
                <AccordionTrigger>
                  <span className="font-bold">
                    <Link
                      href="https://dev.blink.sv/"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline"
                    >
                      Blink
                    </Link>
                  </span>
                  <span className="ml-2 font-normal text-muted-foreground">via GraphQL</span>
                </AccordionTrigger>
                <AccordionContent className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Create an API key in Blink and copy your BTC wallet id. Use the matching
                    GraphQL endpoint for {networkLabel}.
                  </p>
                  <CodeBlock>
                    {isMainnet ? CODE_SNIPPETS.blinkMainnet : CODE_SNIPPETS.blinkTestnet}
                  </CodeBlock>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="clightning">
                <AccordionTrigger>
                  <span className="font-bold">
                    <Link
                      href="https://github.com/ElementsProject/lightning"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline"
                    >
                      Core Lightning
                    </Link>
                  </span>
                  <span className="ml-2 font-normal text-muted-foreground">via HTTPS</span>
                </AccordionTrigger>
                <AccordionContent>
                  <CodeBlock>{CODE_SNIPPETS.clightning}</CodeBlock>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="lnbits">
                <AccordionTrigger>
                  <span className="font-bold">
                    <Link
                      href="https://github.com/lnbits/lnbits"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline"
                    >
                      LNBits
                    </Link>
                  </span>
                  <span className="ml-2 font-normal text-muted-foreground">via REST API</span>
                </AccordionTrigger>
                <AccordionContent className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Use an invoice or admin wallet API key from your LNBits instance. The LNBits
                    backend node determines mainnet vs testnet.
                  </p>
                  <CodeBlock>{CODE_SNIPPETS.lnbits}</CodeBlock>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="lnd">
                <AccordionTrigger>
                  <span className="font-bold">
                    <Link
                      href="https://docs.lightning.engineering/"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline"
                    >
                      LND
                    </Link>
                  </span>
                  <span className="ml-2 font-normal text-muted-foreground">via the REST API</span>
                </AccordionTrigger>
                <AccordionContent className="space-y-2">
                  <CodeBlock>{CODE_SNIPPETS.lnd1}</CodeBlock>
                  <CodeBlock>{CODE_SNIPPETS.lnd2}</CodeBlock>
                  <p className="text-sm text-muted-foreground">
                    Provide a macaroon with invoices:write (and info:read for node details). Use
                    the macaroon path that matches {networkLabel}.
                  </p>
                  <CodeBlock>
                    {isMainnet ? CODE_SNIPPETS.lndMacaroon : CODE_SNIPPETS.lndMacaroonTestnet}
                  </CodeBlock>
                  <p className="text-sm text-muted-foreground">
                    You can omit certthumbprint if the certificate is trusted. Otherwise:
                  </p>
                  <CodeBlock>{CODE_SNIPPETS.lndThumbprint}</CodeBlock>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="lndhub">
                <AccordionTrigger>
                  <span className="font-bold">
                    <Link
                      href="https://bluewallet.io/lndhub/"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline"
                    >
                      LNDhub
                    </Link>
                  </span>
                  <span className="ml-2 font-normal text-muted-foreground">via the REST API</span>
                </AccordionTrigger>
                <AccordionContent className="space-y-2">
                  <CodeBlock>{CODE_SNIPPETS.lndhub}</CodeBlock>
                  <p className="text-sm text-muted-foreground">
                    BlueWallet Export/Backup shows an lndhub:// URL that CryptoPay Server can
                    convert:
                  </p>
                  <CodeBlock>{CODE_SNIPPETS.lndhubUrl}</CodeBlock>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="opennode">
                <AccordionTrigger>
                  <span className="font-bold">
                    <Link
                      href="https://developers.opennode.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline"
                    >
                      OpenNode
                    </Link>
                  </span>
                  <span className="ml-2 font-normal text-muted-foreground">via REST API</span>
                </AccordionTrigger>
                <AccordionContent className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Use the OpenNode API key from your dashboard. Point server at the matching
                    environment for {networkLabel}.
                  </p>
                  <CodeBlock>
                    {isMainnet ? CODE_SNIPPETS.opennodeMainnet : CODE_SNIPPETS.opennodeTestnet}
                  </CodeBlock>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>

          {rows.length > 0 && (
            <Button variant="secondary" onClick={() => setPage(2)}>
              {t('wallets.lightning.backToConnected')}
            </Button>
          )}
        </div>
      )}

      {page === 2 && (
        <div className="space-y-4">
          {rows.length === 0 ? (
            <Card className="flex flex-col items-center gap-3 p-10 text-center">
              <WalletCards className="h-8 w-8 text-muted-foreground" />
              <div>
                <p className="font-medium">
                  {t('wallets.lightning.noNodeTitle', { network: networkLabel })}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{t('wallets.lightning.noNodeDesc')}</p>
              </div>
              <Button onClick={() => setPage(1)}>{t('wallets.lightning.connectNode')}</Button>
            </Card>
          ) : (
            rows.map((item) => (
              <Card
                key={item.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{item.kind}</span>
                    <Badge variant={item.enabled ? 'default' : 'outline'}>
                      {item.enabled ? t('wallets.lightning.enabled') : t('wallets.lightning.disabled')}
                    </Badge>
                    <Badge variant="secondary">{networkLabel}</Badge>
                  </div>
                  <p className="truncate text-sm text-muted-foreground">{item.server}</p>
                  <p className="text-sm">
                    {t('wallets.lightning.balance')}:{' '}
                    <span className="font-medium tabular-nums">
                      {formatBtcBalance(item.balance)}
                    </span>
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('wallets.lightning.openDetailsAria')}
                  onClick={() => {
                    setCurrentRow(item)
                    setPage(3)
                  }}
                >
                  <ChevronRight className="h-5 w-5" />
                </Button>
              </Card>
            ))
          )}
        </div>
      )}

      {page === 3 && (
        <div className="space-y-8">
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">{t('wallets.lightning.customNodeLabel')}</span>
              <span className="font-semibold">{currentRow?.kind}</span>
              <Badge variant="secondary">{networkLabel}</Badge>
              <Badge variant={currentRow.enabled ? 'default' : 'outline'}>
                {currentRow.enabled ? t('wallets.lightning.enabled') : t('wallets.lightning.disabled')}
              </Badge>
            </div>
            <p className="break-all text-sm text-muted-foreground">{currentRow?.server}</p>
            <p>
              {t('wallets.lightning.balance')}:{' '}
              <span className="font-semibold tabular-nums">
                {formatBtcBalance(currentRow.balance)}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setText(currentRow.text)
                  setPage(1)
                }}
              >
                {t('wallets.lightning.changeConnection')}
              </Button>
              <Button
                className="bg-emerald-600 hover:bg-emerald-500"
                onClick={() => setOpenDialog(true)}
              >
                {t('wallets.lightning.sendPayment')}
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                checked={currentRow.enabled}
                onCheckedChange={() =>
                  setCurrentRow({ ...currentRow, enabled: !currentRow.enabled })
                }
              />
              <span className={currentRow.enabled ? 'text-emerald-600' : 'text-muted-foreground'}>
                {currentRow.enabled
                  ? t('wallets.lightning.enabledForInvoices')
                  : t('wallets.lightning.disabledForInvoices')}
              </span>
            </div>
          </Card>

          <div>
            <h2 className="text-lg font-semibold">{t('wallets.lightning.paymentDisplay')}</h2>
            <div className="mt-3 space-y-3">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={currentRow.showAmountSatoshis}
                  onCheckedChange={() =>
                    setCurrentRow({
                      ...currentRow,
                      showAmountSatoshis: !currentRow.showAmountSatoshis,
                    })
                  }
                />
                {t('wallets.lightning.showAmountSatoshis')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={currentRow.showHopHint}
                  onCheckedChange={() =>
                    setCurrentRow({ ...currentRow, showHopHint: !currentRow.showHopHint })
                  }
                />
                {t('wallets.lightning.showHopHint')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={currentRow.showUnifyUrlAndQrcode}
                  onCheckedChange={() =>
                    setCurrentRow({
                      ...currentRow,
                      showUnifyUrlAndQrcode: !currentRow.showUnifyUrlAndQrcode,
                    })
                  }
                />
                {t('wallets.lightning.unifyUrlQr')}
              </label>
            </div>
          </div>

          <div>
            <h2 className="text-lg font-semibold">{t('wallets.lightning.lnurl')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('wallets.lightning.lnurlDesc')}</p>
            <div className="mt-3 space-y-3">
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={currentRow.showLnurl}
                  onCheckedChange={() =>
                    setCurrentRow({ ...currentRow, showLnurl: !currentRow.showLnurl })
                  }
                />
                {t('wallets.lightning.enableLnurl')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={currentRow.showLnurlClassicMode}
                  onCheckedChange={() =>
                    setCurrentRow({
                      ...currentRow,
                      showLnurlClassicMode: !currentRow.showLnurlClassicMode,
                    })
                  }
                />
                {t('wallets.lightning.lnurlClassic')}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={currentRow.showAllowPayeePassComment}
                  onCheckedChange={() =>
                    setCurrentRow({
                      ...currentRow,
                      showAllowPayeePassComment: !currentRow.showAllowPayeePassComment,
                    })
                  }
                />
                {t('wallets.lightning.allowPayeeComment')}
              </label>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              size="lg"
              className="bg-emerald-600 hover:bg-emerald-500"
              onClick={onClickSaveSetting}
            >
              {t('wallets.lightning.save')}
            </Button>
            <Button size="lg" variant="secondary" onClick={() => setPage(2)}>
              {t('wallets.lightning.back')}
            </Button>
          </div>
        </div>
      )}

      <SendLightningAssetsDialog
        openDialog={openDialog}
        setOpenDialog={setOpenDialog}
        onClickSendLightningAssets={onClickSendLightningAssets}
      />
    </div>
  )
}

export default Lightning
