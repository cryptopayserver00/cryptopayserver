import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import axios from '@/utils/http/axios'
import { Http } from '@/utils/http/http'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { LoadingBlock } from '@/components/Common/LoadingBlock'

type Campaign = {
  title: string
  description: string
  goalAmount: number
  raisedAmount: number
  progress: number
  currency: string
}

export default function PublicCrowdfund() {
  const router = useRouter()
  const publicId = String(router.query.id || '')
  const token = String(router.query.t || '')
  const [campaign, setCampaign] = useState<Campaign | null>(null)
  const [amount, setAmount] = useState('')
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(true)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!router.isReady) return
    const load = async () => {
      try {
        setLoading(true)
        if (!publicId || !token) {
          setError('Invalid crowdfund link')
          return
        }
        const response: any = await axios.get(Http.find_crowdfund_public, {
          params: { public_id: publicId, t: token },
        })
        if (response.result) setCampaign(response.data)
        else setError(response.message || 'Not found')
      } catch (e) {
        setError(getApiErrorMessage(e))
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [router.isReady, publicId, token])

  const onContribute = async () => {
    try {
      setPaying(true)
      setError('')
      const response: any = await axios.post(Http.create_crowdfund_invoice, {
        public_id: publicId,
        access_token: token,
        amount,
        email: email || undefined,
      })
      if (response.result && response.data?.checkoutUrl) {
        window.location.href = response.data.checkoutUrl
        return
      }
      setError(response.message || 'Unable to create invoice')
    } catch (e) {
      setError(getApiErrorMessage(e))
    } finally {
      setPaying(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <LoadingBlock label="Loading campaign…" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Card>
        <CardHeader>
          <CardTitle>{campaign?.title || 'Crowdfund'}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {campaign && (
            <>
              {campaign.description && (
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                  {campaign.description}
                </p>
              )}
              <div>
                <div className="mb-1 flex justify-between text-sm">
                  <span>
                    Raised {campaign.raisedAmount} {campaign.currency}
                  </span>
                  <span>
                    Goal {campaign.goalAmount} {campaign.currency}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-emerald-600 transition-all"
                    style={{ width: `${campaign.progress}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{campaign.progress}% funded</p>
              </div>
            </>
          )}

          <div className="space-y-2">
            <Label htmlFor="amount">Contribution amount</Label>
            <Input
              id="amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email (optional)</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button
            className="w-full bg-emerald-600 hover:bg-emerald-500"
            disabled={paying || !amount || !campaign}
            onClick={onContribute}
          >
            {paying ? 'Creating invoice…' : 'Contribute'}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
