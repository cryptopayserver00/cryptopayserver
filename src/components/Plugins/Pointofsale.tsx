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
  currency: string
  defaultAmount?: number | null
  shareUrl: string
}

export const Pointofsale = () => {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<Row[]>([])
  const [name, setName] = useState('')
  const [currency, setCurrency] = useState('USD')
  const [defaultAmount, setDefaultAmount] = useState('')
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
      const response: any = await axios.get(Http.find_point_of_sales, {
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
      if (!name.trim()) {
        setSnackSeverity('error')
        setSnackMessage('App name is required')
        setSnackOpen(true)
        return
      }
      setSaving(true)
      const response: any = await axios.post(Http.create_point_of_sale, {
        user_id: userId,
        store_id: storeId,
        network: isMainnet ? 1 : 2,
        name: name.trim(),
        currency,
        default_amount: defaultAmount || undefined,
        default_chain_id: Number(defaultChainId) || 1,
        default_crypto: defaultCrypto,
      })
      if (response.result) {
        setName('')
        setDefaultAmount('')
        setSnackSeverity('success')
        setSnackMessage('Point of Sale created')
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

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <LoadingBlock label={t('plugins.pointOfSale.loading')} />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-bold tracking-tight">{t('plugins.pointOfSale.title')}</h1>
          <Badge variant={isMainnet ? 'default' : 'secondary'}>
            {isMainnet ? t('plugins.mainnet') : t('plugins.testnet')}
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{t('plugins.pointOfSale.description')}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('plugins.pointOfSale.createApp')}</CardTitle>
          <CardDescription>{t('plugins.pointOfSale.createAppDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label>App name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Front desk" />
          </div>
          <div className="space-y-2">
            <Label>Currency</Label>
            <Input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />
          </div>
          <div className="space-y-2">
            <Label>Default amount (optional)</Label>
            <Input
              value={defaultAmount}
              onChange={(e) => setDefaultAmount(e.target.value)}
              placeholder="Leave blank for keypad entry"
            />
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
          <Card className="p-8 text-center text-sm text-muted-foreground">No POS apps yet.</Card>
        ) : (
          rows.map((row) => (
            <Card key={row.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold">{row.name}</p>
                <p className="text-sm text-muted-foreground">
                  {row.currency}
                  {row.defaultAmount != null ? ` · default ${row.defaultAmount}` : ''}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await navigator.clipboard.writeText(row.shareUrl)
                    setCopiedId(row.id)
                    setTimeout(() => setCopiedId(null), 1200)
                  }}
                >
                  {copiedId === row.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <a href={row.shareUrl} target="_blank" rel="noreferrer">
                    Open <ExternalLink className="ml-1 h-3.5 w-3.5" />
                  </a>
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}

export default Pointofsale
