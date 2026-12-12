import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import {
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Share2,
  Shield,
  Wallet,
} from 'lucide-react'
import { SiteLogo } from '@/components/Logo/SiteLogo'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { getSiteOrigin } from '@/utils/seo'
import { cn } from '@/lib/utils'
import type { PublicStoreProfile } from '@/lib/store/public-store'

export default function StorePublicPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const slugOrId = typeof router.query.slug === 'string' ? router.query.slug : ''

  const [store, setStore] = useState<PublicStoreProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  const shareUrl = useMemo(() => {
    if (!store?.slug) return ''
    return `${getSiteOrigin()}/s/${store.slug}`
  }, [store?.slug])

  useEffect(() => {
    if (!router.isReady) return
    if (!slugOrId) {
      setLoading(false)
      setError(t('public.store.invalidLink'))
      return
    }

    let cancelled = false
    const load = async () => {
      try {
        setLoading(true)
        setError('')
        const response: any = await axios.get(Http.find_public_store_by_id, {
          params: { slug: slugOrId },
        })
        if (cancelled) return
        if (response.result && response.data) {
          const profile = response.data as PublicStoreProfile
          setStore(profile)
          // Keep the URL on the custom slug when opened via numeric id client-side.
          if (profile.slug && profile.slug !== slugOrId) {
            void router.replace(`/s/${profile.slug}`, undefined, { shallow: true })
          }
        } else {
          setStore(null)
          setError(response.message || t('public.store.unavailable'))
        }
      } catch (e) {
        if (cancelled) return
        setStore(null)
        setError(getApiErrorMessage(e))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [router.isReady, slugOrId])

  const handleCopy = async () => {
    if (!shareUrl) return
    await navigator.clipboard.writeText(shareUrl)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  const handleNativeShare = async () => {
    if (!shareUrl || !store) return
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: store.name,
          text: store.intro || `${store.name} accepts crypto payments`,
          url: shareUrl,
        })
        return
      } catch {
        // fall through to copy
      }
    }
    await handleCopy()
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <LoadingBlock label={t('public.store.loading')} />
      </div>
    )
  }

  if (!store) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-4 text-center">
        <SiteLogo href="/" wordmark="CryptoPayServer" size="md" />
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">{t('public.store.notFound')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {error || t('public.store.unavailableDesc')}
        </p>
        <Button asChild className="mt-6">
          <Link href="/">Back home</Link>
        </Button>
      </div>
    )
  }

  const brand = store.brandColor || '#0F766E'

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden bg-[#F7FAF9] text-slate-900 dark:bg-background dark:text-foreground">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-56 opacity-90"
        style={{
          background: `linear-gradient(180deg, ${brand}22 0%, transparent 100%)`,
        }}
        aria-hidden
      />

      <div className="relative mx-auto max-w-3xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
        <div className="mb-8 flex items-center justify-between gap-3">
          <SiteLogo href="/" size="sm" />
          <Badge
            variant="outline"
            className="border-teal-800/20 bg-white/70 text-teal-900 dark:border-teal-400/30 dark:bg-card/70 dark:text-teal-200"
          >
            Accepts crypto
          </Badge>
        </div>

        <article
          className={cn(
            'overflow-hidden rounded-3xl border border-slate-900/8 bg-white/90 shadow-[0_24px_60px_-36px_rgba(15,23,42,0.45)] backdrop-blur-sm dark:border-border dark:bg-card/90 dark:shadow-none'
          )}
          style={{ borderTop: `4px solid ${brand}` }}
        >
          <div className="space-y-6 p-6 sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              {store.logoUrl ? (
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border bg-white shadow-sm dark:bg-card">
                  <Image
                    src={store.logoUrl}
                    alt={`${store.name} logo`}
                    fill
                    className="object-contain p-2"
                    sizes="80px"
                  />
                </div>
              ) : (
                <div
                  className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl text-2xl font-semibold text-white shadow-sm"
                  style={{ backgroundColor: brand }}
                  aria-hidden
                >
                  {store.name.slice(0, 1).toUpperCase()}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{store.name}</h1>
                <p className="mt-2 text-sm text-slate-600 dark:text-muted-foreground">
                  Cryptocurrency payments
                  {store.currency ? (
                    <>
                      {' '}
                      · priced in{' '}
                      <span className="font-medium text-slate-800 dark:text-foreground">
                        {store.currency}
                      </span>
                    </>
                  ) : null}
                </p>
              </div>
            </div>

            <p className="text-base leading-relaxed text-slate-700 sm:text-lg dark:text-muted-foreground">
              {store.intro ||
                `${store.name} accepts crypto payments on self-hosted infrastructure — keys stay with the merchant.`}
            </p>

            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => void handleNativeShare()}
                className="gap-2 text-white hover:opacity-95"
                style={{ backgroundColor: brand }}
              >
                <Share2 className="h-4 w-4" />
                Share store
              </Button>
              <Button variant="outline" onClick={() => void handleCopy()} className="gap-2">
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                {copied ? t('public.store.copied') : t('public.store.copyLink')}
              </Button>
              {store.website ? (
                <Button variant="secondary" asChild className="gap-2">
                  <a href={store.website} target="_blank" rel="noreferrer">
                    {t('public.store.visitWebsite')}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              ) : null}
            </div>

            {shareUrl ? (
              <div className="rounded-xl border border-dashed bg-slate-50 px-3 py-2 dark:bg-muted/40">
                <p className="truncate font-mono text-xs text-slate-600">{shareUrl}</p>
              </div>
            ) : null}
          </div>

          <div className="border-t border-slate-900/5 bg-slate-50/80 px-6 py-6 sm:px-8">
            <div className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-800">
              <Wallet className="h-4 w-4 text-teal-800" />
              Supported networks
            </div>
            {store.networks.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {store.networks.map((name) => (
                  <Badge
                    key={name}
                    variant="secondary"
                    className="rounded-full bg-white px-3 py-1 text-slate-700 shadow-sm"
                  >
                    {name}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-600">
                This merchant accepts crypto through CryptoPayServer once their wallet is connected.
              </p>
            )}
          </div>
        </article>

        <div className="mt-8 flex flex-col items-center gap-3 text-center text-sm text-slate-500">
          <p className="inline-flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5" />
            Secured by{' '}
            <Link href="/" className="font-medium text-slate-800 hover:underline">
              CryptoPayServer
            </Link>
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-teal-800 hover:underline"
          >
            Run your own crypto checkout
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  )
}
