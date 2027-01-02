import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  useSnackPresistStore,
  useStorePresistStore,
  useUserPresistStore,
} from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'
import UsageDashboard from '@/components/Ai/UsageDashboard'

type AiSetting = {
  enabled: boolean
  keyMode: 'platform' | 'byok'
  baseUrl: string
  model: string
  hasApiKey: boolean
  apiKeyTail: string
  platformGranted: boolean
  platformEnabled: boolean
  monthlyRequestLimit: number
  monthlyTokenLimit: number
  planCode: string
  defaultMonthlyRequestLimit: number
  defaultMonthlyTokenLimit: number
  access?: {
    available: boolean
    reason: string
    usage: {
      platformRequests: number
      platformTokens: number
      byokRequests: number
      byokTokens: number
    }
    quota: {
      requestLimit: number
      tokenLimit: number
      requestsRemaining: number | null
      tokensRemaining: number | null
    }
    periodKey: string
    billingEnabled?: boolean
    subscription?: {
      active: boolean
      planCode: string
      source: string | null
      expiresAt: string | null
    }
  }
}

const AiSettings = () => {
  const { t } = useTranslation()
  const { storeId } = useStorePresistStore(useShallow((state) => ({ storeId: state.storeId })))
  const { userId } = useUserPresistStore(useShallow((state) => ({ userId: state.userId })))
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore()

  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [setting, setSetting] = useState<AiSetting | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [keyMode, setKeyMode] = useState<'platform' | 'byok'>('platform')
  const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1')
  const [model, setModel] = useState('gpt-4o-mini')
  const [apiKey, setApiKey] = useState('')

  const notify = (severity: 'success' | 'error', message: string) => {
    setSnackSeverity(severity)
    setSnackMessage(message)
    setSnackOpen(true)
  }

  const apply = (data: AiSetting) => {
    setSetting(data)
    setEnabled(Boolean(data.enabled))
    setKeyMode(data.keyMode === 'byok' ? 'byok' : 'platform')
    setBaseUrl(data.baseUrl || 'https://api.openai.com/v1')
    setModel(data.model || 'gpt-4o-mini')
    setApiKey('')
  }

  const load = useCallback(async () => {
    if (!storeId || !userId) return
    setLoading(true)
    try {
      const resp: any = await axios.get(Http.find_ai_setting, {
        params: { store_id: storeId, user_id: userId },
      })
      if (resp?.result) apply(resp.data)
      else notify('error', resp?.message || t('settings.ai.loadFailed'))
    } catch (e: any) {
      notify('error', getApiErrorMessage(e, t('settings.ai.loadFailed')))
    } finally {
      setLoading(false)
    }
  }, [storeId, userId, t])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    setSaving(true)
    try {
      const resp: any = await axios.put(Http.update_ai_setting, {
        store_id: storeId,
        user_id: userId,
        enabled,
        key_mode: keyMode,
        base_url: baseUrl,
        model,
        api_key: apiKey || undefined,
      })
      if (resp?.result) {
        notify('success', t('settings.ai.saved'))
        await load()
      } else {
        notify('error', resp?.message || t('settings.ai.saveFailed'))
      }
    } catch (e: any) {
      notify('error', getApiErrorMessage(e, t('settings.ai.saveFailed')))
    } finally {
      setSaving(false)
    }
  }

  const test = async () => {
    setTesting(true)
    try {
      const resp: any = await axios.post(Http.test_ai_setting, {
        store_id: storeId,
        user_id: userId,
        key_mode: keyMode,
        base_url: baseUrl,
        model,
        api_key: apiKey || undefined,
      })
      if (resp?.result) notify('success', t('settings.ai.testOk'))
      else notify('error', resp?.message || t('settings.ai.testFailed'))
    } catch (e: any) {
      notify('error', getApiErrorMessage(e, t('settings.ai.testFailed')))
    } finally {
      setTesting(false)
    }
  }

  const clearKey = async () => {
    setSaving(true)
    try {
      const resp: any = await axios.put(Http.update_ai_setting, {
        store_id: storeId,
        user_id: userId,
        clear_api_key: true,
      })
      if (resp?.result) {
        notify('success', t('settings.ai.keyCleared'))
        await load()
      } else {
        notify('error', resp?.message || t('settings.ai.saveFailed'))
      }
    } catch (e: any) {
      notify('error', getApiErrorMessage(e, t('settings.ai.saveFailed')))
    } finally {
      setSaving(false)
    }
  }

  if (loading && !setting) {
    return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
  }

  const quota = setting?.access?.quota

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {t('settings.ai.title')}
            {setting?.access?.available ? (
              <Badge variant="secondary">{t('assistant.ready')}</Badge>
            ) : (
              <Badge variant="outline">{t('assistant.unavailable')}</Badge>
            )}
          </CardTitle>
          <CardDescription>{t('settings.ai.desc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label>{t('settings.ai.enable')}</Label>
              <p className="text-sm text-muted-foreground">{t('settings.ai.enableHint')}</p>
            </div>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>

          <div className="space-y-2">
            <Label>{t('settings.ai.keyMode')}</Label>
            <Select value={keyMode} onValueChange={(v) => setKeyMode(v as 'platform' | 'byok')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="platform">{t('settings.ai.modePlatform')}</SelectItem>
                <SelectItem value="byok">{t('settings.ai.modeByok')}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground">
              {keyMode === 'platform' ? t('settings.ai.modePlatformHint') : t('settings.ai.modeByokHint')}
            </p>
          </div>

          {keyMode === 'platform' && (
            <div className="rounded-md border p-3 text-sm space-y-1">
              <p>
                {t('settings.ai.platformStatus')}:{' '}
                {setting?.platformEnabled ? t('settings.ai.platformOn') : t('settings.ai.platformOff')}
              </p>
              <p>
                {t('settings.ai.grantStatus')}:{' '}
                {setting?.platformGranted ? t('settings.ai.granted') : t('settings.ai.notGranted')}
              </p>
              <p>
                {t('settings.ai.planCode')}: {setting?.planCode || 'none'}
              </p>
              {setting?.access?.subscription?.active ? (
                <p>
                  {t('settings.ai.subscriptionLine', {
                    source: setting.access.subscription.source || 'paid',
                    expires: setting.access.subscription.expiresAt
                      ? new Date(setting.access.subscription.expiresAt).toLocaleDateString()
                      : t('settings.ai.noExpiry'),
                  })}
                </p>
              ) : setting?.access?.billingEnabled ? (
                <p>
                  {t('settings.ai.buyPlanHint')}{' '}
                  <Link href="/pricing" className="underline">
                    {t('settings.ai.openPricing')}
                  </Link>
                </p>
              ) : null}
              {quota && (
                <p>
                  {t('settings.ai.quotaLine', {
                    requests: quota.requestLimit || t('settings.ai.unlimited'),
                    tokens: quota.tokenLimit || t('settings.ai.unlimited'),
                    remaining:
                      quota.requestsRemaining == null
                        ? t('settings.ai.unlimited')
                        : quota.requestsRemaining,
                  })}
                </p>
              )}
            </div>
          )}

          {keyMode === 'byok' && (
            <>
              <div className="space-y-2">
                <Label>{t('settings.ai.baseUrl')}</Label>
                <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>{t('settings.ai.model')}</Label>
                <Input value={model} onChange={(e) => setModel(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>{t('settings.ai.apiKey')}</Label>
                <Input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={
                    setting?.hasApiKey
                      ? t('settings.ai.apiKeyKeep', { tail: setting.apiKeyTail })
                      : t('settings.ai.apiKeyPlaceholder')
                  }
                />
                <p className="text-sm text-muted-foreground">{t('settings.ai.apiKeyHint')}</p>
              </div>
            </>
          )}

          {setting?.access && !setting.access.available && setting.access.reason && (
            <p className="text-sm text-amber-700 dark:text-amber-400">{setting.access.reason}</p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => void save()} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {t('settings.shared.save')}
            </Button>
            <Button type="button" variant="outline" onClick={() => void test()} disabled={testing}>
              {testing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {t('settings.ai.test')}
            </Button>
            {setting?.hasApiKey && (
              <Button type="button" variant="ghost" onClick={() => void clearKey()} disabled={saving}>
                {t('settings.ai.clearKey')}
              </Button>
            )}
            <Button type="button" variant="secondary" asChild>
              <Link href="/assistant">{t('settings.ai.openAssistant')}</Link>
            </Button>
            <Button type="button" variant="outline" asChild>
              <Link href="/pricing">{t('settings.ai.openPricing')}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
      <UsageDashboard endpoint={Http.ai_usage} storeId={storeId} />
    </div>
  )
}

export default AiSettings
