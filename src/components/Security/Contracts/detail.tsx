import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Copy, ExternalLink } from 'lucide-react'
import { SiGithub } from '@icons-pack/react-simple-icons'
import { PageHeader, PageShell } from '@/components/Layout/PageHeader'
import { AuditBadge } from '@/components/Security/AuditBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  CONTRACTS_PAGE_PATH,
  currentBytecodeHash,
  findContract,
  githubSourceUrl,
  resolveAuditStatus,
} from '@/lib/contracts/catalog'
import { useSnackPresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'

const ContractDetailPage = () => {
  const { t } = useTranslation()
  const router = useRouter()
  const id = typeof router.query.id === 'string' ? router.query.id : ''
  const entry = findContract(id)
  const [source, setSource] = useState('')
  const [sourceError, setSourceError] = useState(false)
  const { setSnackMessage, setSnackOpen, setSnackSeverity } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
      setSnackSeverity: state.setSnackSeverity,
    }))
  )

  useEffect(() => {
    if (!entry?.publicSourcePath) {
      setSource('')
      setSourceError(false)
      return
    }
    let cancelled = false
    setSource('')
    setSourceError(false)
    fetch(entry.publicSourcePath)
      .then(async (response) => {
        if (!response.ok) throw new Error('source')
        return response.text()
      })
      .then((text) => {
        if (!cancelled) setSource(text)
      })
      .catch(() => {
        if (!cancelled) setSourceError(true)
      })
    return () => {
      cancelled = true
    }
  }, [entry?.publicSourcePath])

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setSnackSeverity('success')
      setSnackMessage(t('contracts.copied'))
      setSnackOpen(true)
    } catch {
      setSnackSeverity('error')
      setSnackMessage(t('contracts.copyFailed'))
      setSnackOpen(true)
    }
  }

  if (!router.isReady) {
    return (
      <PageShell>
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      </PageShell>
    )
  }

  if (!entry) {
    return (
      <PageShell>
        <PageHeader title={t('contracts.notFoundTitle')} description={t('contracts.notFoundDesc')} />
        <Button asChild variant="outline">
          <Link href={CONTRACTS_PAGE_PATH}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t('contracts.backToList')}
          </Link>
        </Button>
      </PageShell>
    )
  }

  const status = resolveAuditStatus(entry)
  const hash = currentBytecodeHash(entry)
  const githubUrl = githubSourceUrl(entry)
  const abiText = entry.abi ? JSON.stringify(entry.abi, null, 2) : ''

  return (
    <PageShell>
      <Button asChild variant="ghost" className="-ml-2 w-fit px-2">
        <Link href={CONTRACTS_PAGE_PATH}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          {t('contracts.backToList')}
        </Link>
      </Button>

      <PageHeader
        title={entry.name}
        description={t(entry.roleKey)}
        actions={<AuditBadge status={status} />}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('contracts.auditTitle')}</CardTitle>
          <CardDescription>{t(`contracts.auditNotes.${status}`)}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {status === 'audited' ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <p>
                <span className="text-muted-foreground">{t('contracts.firm')}: </span>
                {entry.audit.firm}
              </p>
              <p>
                <span className="text-muted-foreground">{t('contracts.date')}: </span>
                {entry.audit.date}
              </p>
              <p className="sm:col-span-2">
                <a
                  href={entry.audit.reportUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  {t('contracts.report')}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </p>
            </div>
          ) : null}

          {entry.kind === 'external' && entry.vendorAuditUrl ? (
            <a
              href={entry.vendorAuditUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              {t('contracts.vendorAudits', { vendor: entry.vendorName || entry.name })}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('contracts.detailsTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <p>
            <span className="text-muted-foreground">{t('contracts.chains')}: </span>
            {entry.chains.join(', ')}
          </p>
          {entry.compiler ? (
            <p>
              <span className="text-muted-foreground">{t('contracts.compiler')}: </span>
              {entry.compiler}
              {entry.optimized ? ` · ${t('contracts.optimized', { runs: entry.runs })}` : ''}
            </p>
          ) : null}
          {entry.create2Prefix ? (
            <p>
              <span className="text-muted-foreground">{t('contracts.create2Prefix')}: </span>
              <span className="font-mono">{entry.create2Prefix}</span>
            </p>
          ) : null}
          {hash ? (
            <div className="sm:col-span-2">
              <p className="text-muted-foreground">{t('contracts.bytecodeHash')}</p>
              <div className="mt-1 flex items-start gap-2">
                <code className="break-all font-mono text-xs">{hash}</code>
                <Button type="button" variant="ghost" size="icon" onClick={() => copyText(hash)}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            {githubUrl ? (
              <Button asChild variant="outline" size="sm">
                <a href={githubUrl} target="_blank" rel="noreferrer">
                  <SiGithub className="mr-2 h-4 w-4" />
                  {t('contracts.viewGithub')}
                </a>
              </Button>
            ) : null}
            {entry.publicSourcePath ? (
              <Button asChild variant="outline" size="sm">
                <a href={entry.publicSourcePath} download={entry.sourceFile || undefined}>
                  {t('contracts.downloadSource')}
                </a>
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {entry.kind === 'cps' ? (
        <Tabs defaultValue="source">
          <TabsList>
            <TabsTrigger value="source">{t('contracts.tabSource')}</TabsTrigger>
            <TabsTrigger value="abi">{t('contracts.tabAbi')}</TabsTrigger>
          </TabsList>
          <TabsContent value="source">
            <Card>
              <CardContent className="pt-4">
                {sourceError ? (
                  <p className="text-sm text-muted-foreground">{t('contracts.sourceUnavailable')}</p>
                ) : (
                  <pre className="max-h-[640px] overflow-auto rounded-lg bg-muted/40 p-4 font-mono text-xs leading-relaxed">
                    {source || t('common.loading')}
                  </pre>
                )}
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="abi">
            <Card>
              <CardContent className="pt-4">
                <pre className="max-h-[640px] overflow-auto rounded-lg bg-muted/40 p-4 font-mono text-xs leading-relaxed">
                  {abiText}
                </pre>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      ) : (
        <p className="text-sm leading-relaxed text-muted-foreground">{t('contracts.safeNote')}</p>
      )}
    </PageShell>
  )
}

export default ContractDetailPage
