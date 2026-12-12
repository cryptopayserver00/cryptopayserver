import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Copy, Check, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'
import { LoadingBlock } from '@/components/Common/LoadingBlock'

type Row = {
  id: number
  publicId: string
  name: string
  description: string
  amount: number
  currency: string
  buttonText: string
  shareUrl: string
  embedHtml: string
  defaultChainId?: number | null
  defaultCrypto?: string | null
}

export const Paybutton = () => {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<Row[]>([])
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState('USD')
  const [buttonText, setButtonText] = useState('Pay with crypto')
  const [defaultChainId, setDefaultChainId] = useState('1')
  const [defaultCrypto, setDefaultCrypto] = useState('BTC')
  const [saving, setSaving] = useState(false)
  const [copiedId, setCopiedId] = useState<number | null>(null)

  const { userId, network } = useUserPresistStore(
    useShallow((s) => ({ userId: s.userId, network: s.network }))
  )
  const { storeId } = useStorePresistStore(useShallow((s) => ({ storeId: s.storeId })))
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((s) => ({
      setSnackSeverity: s.setSnackSeverity,
      setSnackMessage: s.setSnackMessage,
      setSnackOpen: s.setSnackOpen,
    }))
  )

  const isMainnet = network === 'mainnet'

  const init = async () => {
    try {
      setLoading(true)
      if (!storeId) return
      const response: any = await axios.get(Http.find_pay_buttons, {
        params: { user_id: userId, store_id: storeId, network: isMainnet ? 1 : 2 },
      })
      if (response.result) setRows(response.data || [])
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
  }, [userId, storeId, network])

  const onCreate = async () => {
    try {
      if (!name.trim() || !amount) {
        setSnackSeverity('error')
        setSnackMessage('Name and amount are required')
        setSnackOpen(true)
        return
      }
      setSaving(true)
      const response: any = await axios.post(Http.create_pay_button, {
        user_id: userId,
        store_id: storeId,
        network: isMainnet ? 1 : 2,
        name: name.trim(),
        amount,
        currency,
        button_text: buttonText,
        default_chain_id: Number(defaultChainId) || 1,
        default_crypto: defaultCrypto,
      })
      if (response.result) {
        setName('')
        setAmount('')
        setSnackSeverity('success')
        setSnackMessage('Pay button created')
        setSnackOpen(true)
        await init()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Create failed')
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

  const copy = async (row: Row) => {
    await navigator.clipboard.writeText(row.embedHtml)
    setCopiedId(row.id)
    setTimeout(() => setCopiedId(null), 1200)
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <LoadingBlock label={t('plugins.payButton.loading')} />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-bold tracking-tight">{t('plugins.payButton.title')}</h1>
          <Badge variant={isMainnet ? 'default' : 'secondary'}>
            {isMainnet ? t('plugins.mainnet') : t('plugins.testnet')}
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{t('plugins.payButton.description')}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('plugins.payButton.createButton')}</CardTitle>
          <CardDescription>Uses your store wallet defaults for the selected network.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Donation" />
          </div>
          <div className="space-y-2">
            <Label>Amount</Label>
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="10" />
          </div>
          <div className="space-y-2">
            <Label>Currency</Label>
            <Input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />
          </div>
          <div className="space-y-2">
            <Label>Button text</Label>
            <Input value={buttonText} onChange={(e) => setButtonText(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Default crypto</Label>
            <Input
              value={defaultCrypto}
              onChange={(e) => setDefaultCrypto(e.target.value.toUpperCase())}
            />
          </div>
          <div className="space-y-2">
            <Label>Default chain id</Label>
            <Input value={defaultChainId} onChange={(e) => setDefaultChainId(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Button
              className="bg-emerald-600 hover:bg-emerald-500"
              disabled={saving}
              onClick={onCreate}
            >
              {saving ? 'Creating…' : 'Create'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {rows.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">No pay buttons yet.</Card>
        ) : (
          rows.map((row) => (
            <Card key={row.id} className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold">{row.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {row.amount} {row.currency} · {row.buttonText}
                  </p>
                  <pre className="overflow-x-auto rounded-md bg-muted px-2 py-1 text-xs">
                    {row.embedHtml}
                  </pre>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => copy(row)}>
                    {copiedId === row.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <a href={row.shareUrl} target="_blank" rel="noreferrer">
                      Open <ExternalLink className="ml-1 h-3.5 w-3.5" />
                    </a>
                  </Button>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}

export default Paybutton
