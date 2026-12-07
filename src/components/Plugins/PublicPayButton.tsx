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

export default function PublicPayButton() {
  const router = useRouter()
  const publicId = String(router.query.id || '')
  const token = String(router.query.t || '')
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!router.isReady) return
    if (!publicId || !token) setError('Invalid pay button link')
  }, [router.isReady, publicId, token])

  const onPay = async () => {
    try {
      setLoading(true)
      setError('')
      const response: any = await axios.post(Http.create_pay_button_invoice, {
        public_id: publicId,
        access_token: token,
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
      setLoading(false)
    }
  }

  if (!router.isReady) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <LoadingBlock label="Loading…" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card>
        <CardHeader>
          <CardTitle>Pay with crypto</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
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
            disabled={loading || !publicId || !token}
            onClick={onPay}
          >
            {loading ? 'Creating invoice…' : 'Continue to checkout'}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
