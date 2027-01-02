import React, { Fragment, useCallback, useEffect, useState } from 'react'
import axios from '@/utils/http/axios'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { RefreshCw, ShieldAlert } from 'lucide-react'
import { useSnackPresistStore } from '@/lib/store'

const PAGE_SIZE = 20

type RiskStatus = {
  enabled: boolean
  ofac_ready: boolean
  ofac_count: number
  manual_count: number
  last_ofac_sync: string
  last_ofac_error: string
}

type RiskEntry = {
  id: number
  address: string
  chain_id: number
  list_type: string
  source: string
  reason: string
  asset_hint?: string
}

type AmlHold = {
  id: number
  storeId: number
  orderId: string
  crypto: string
  cryptoAmount: number
  hash: string | null
  fromAddress: string | null
  amlStatus: string
  amlReason: string | null
}

const RiskAdmin = () => {
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore()
  const [status, setStatus] = useState<RiskStatus | null>(null)
  const [entries, setEntries] = useState<RiskEntry[]>([])
  const [holds, setHolds] = useState<AmlHold[]>([])
  const [address, setAddress] = useState('')
  const [listType, setListType] = useState<'block' | 'review'>('block')
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(false)
  const [assistId, setAssistId] = useState<number | null>(null)
  const [assistText, setAssistText] = useState<Record<number, string>>({})
  const [listLoading, setListLoading] = useState(false)
  const [forbidden, setForbidden] = useState(false)

  const [addressQuery, setAddressQuery] = useState('')
  const [listTypeFilter, setListTypeFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [appliedAddress, setAppliedAddress] = useState('')
  const [appliedListType, setAppliedListType] = useState('')
  const [appliedSource, setAppliedSource] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)

  const notify = (severity: 'success' | 'error', message: string) => {
    setSnackSeverity(severity)
    setSnackMessage(message)
    setSnackOpen(true)
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE) || 1)

  const loadOverview = useCallback(async () => {
    setLoading(true)
    try {
      const [statusResp, holdsResp]: any[] = await Promise.all([
        axios.get('/api/admin/risk/status'),
        axios.get('/api/admin/risk/holds'),
      ])
      if (statusResp?.result) setStatus(statusResp.data)
      if (holdsResp?.result) setHolds(holdsResp.data?.holds || [])
      setForbidden(false)
    } catch (e: any) {
      if (e?.response?.status === 401 || e?.response?.status === 403) setForbidden(true)
      else notify('error', e?.response?.data?.message || e?.message || 'Failed to load AML data')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadEntries = useCallback(
    async (targetPage: number) => {
      setListLoading(true)
      try {
        const params: Record<string, string | number> = {
          page: targetPage,
          page_size: PAGE_SIZE,
        }
        if (appliedAddress) params.address = appliedAddress
        if (appliedListType) params.list_type = appliedListType
        if (appliedSource) params.source = appliedSource
        const entriesResp: any = await axios.get('/api/admin/risk/entries', { params })
        if (entriesResp?.result) {
          setEntries(entriesResp.data?.entries || [])
          setTotal(Number(entriesResp.data?.total || 0))
          setPage(Number(entriesResp.data?.page || targetPage))
          setForbidden(false)
        } else {
          notify('error', entriesResp?.message || 'Failed to load risk list')
        }
      } catch (e: any) {
        if (e?.response?.status === 401 || e?.response?.status === 403) setForbidden(true)
        else notify('error', e?.response?.data?.message || e?.message || 'Failed to load risk list')
      } finally {
        setListLoading(false)
      }
    },
    [appliedAddress, appliedListType, appliedSource]
  )

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  useEffect(() => {
    void loadEntries(page)
  }, [loadEntries, page])

  const applyFilters = () => {
    setAppliedAddress(addressQuery.trim())
    setAppliedListType(listTypeFilter)
    setAppliedSource(sourceFilter)
    setPage(1)
  }

  const resetFilters = () => {
    setAddressQuery('')
    setListTypeFilter('')
    setSourceFilter('')
    setAppliedAddress('')
    setAppliedListType('')
    setAppliedSource('')
    setPage(1)
  }

  const refreshAll = async () => {
    await Promise.all([loadOverview(), loadEntries(page)])
  }

  const addEntry = async () => {
    const resp: any = await axios.post('/api/admin/risk/entries', {
      address: address.trim(),
      list_type: listType,
      reason: reason.trim(),
    })
    if (resp?.result) {
      notify('success', 'List entry saved')
      setAddress('')
      setReason('')
      await refreshAll()
    } else {
      notify('error', resp?.message || 'Failed to save entry')
    }
  }

  const removeEntry = async (id: number) => {
    const resp: any = await axios.post('/api/admin/risk/delete_entry', { id })
    if (resp?.result) {
      notify('success', 'Entry removed')
      const nextPage = entries.length === 1 && page > 1 ? page - 1 : page
      if (nextPage !== page) setPage(nextPage)
      else await refreshAll()
    } else {
      notify('error', resp?.message || 'Failed to remove entry')
    }
  }

  const assistHold = async (invoiceId: number) => {
    setAssistId(invoiceId)
    try {
      const resp: any = await axios.post('/api/admin/ai/risk_assist', { invoice_id: invoiceId })
      if (resp?.result) {
        setAssistText((prev) => ({ ...prev, [invoiceId]: String(resp.data?.advice || '') }))
      } else {
        notify('error', resp?.message || 'Could not review this hold')
      }
    } catch (e: any) {
      notify('error', e?.response?.data?.message || e?.message || 'Could not review this hold')
    } finally {
      setAssistId(null)
    }
  }

  const decide = async (invoiceId: number, decision: 'allow' | 'reject') => {
    const resp: any = await axios.post('/api/admin/risk/decide_hold', {
      invoice_id: invoiceId,
      decision,
    })
    if (resp?.result) {
      notify('success', decision === 'allow' ? 'Payment settled' : 'Payment rejected')
      await loadOverview()
    } else {
      notify('error', resp?.message || 'Failed to update hold')
    }
  }

  const syncOfac = async () => {
    const resp: any = await axios.post('/api/admin/risk/sync_ofac')
    if (resp?.result) {
      notify('success', 'OFAC list synced')
      await refreshAll()
    } else {
      notify('error', resp?.message || 'OFAC sync failed')
    }
  }

  if (forbidden) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        Platform administrator access required.
      </div>
    )
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <ShieldAlert className="h-6 w-6" />
            Address risk
          </h1>
          <p className="text-sm text-muted-foreground">
            Platform lists and inbound payment holds. Stores only see the resulting block or review state.
          </p>
        </div>
        <Button variant="outline" onClick={() => void refreshAll()} disabled={loading || listLoading}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <div className="rounded-xl border p-4">
          <p className="text-xs text-muted-foreground">Screening</p>
          <p className="text-lg font-semibold">{status?.enabled ? 'Enabled' : 'Disabled'}</p>
        </div>
        <div className="rounded-xl border p-4">
          <p className="text-xs text-muted-foreground">OFAC ready</p>
          <p className="text-lg font-semibold">{status?.ofac_ready ? 'Yes' : 'No'}</p>
        </div>
        <div className="rounded-xl border p-4">
          <p className="text-xs text-muted-foreground">OFAC addresses</p>
          <p className="text-lg font-semibold">{status?.ofac_count ?? 0}</p>
        </div>
        <div className="rounded-xl border p-4">
          <p className="text-xs text-muted-foreground">Manual entries</p>
          <p className="text-lg font-semibold">{status?.manual_count ?? 0}</p>
        </div>
      </div>
      {status?.last_ofac_error ? (
        <p className="text-sm text-red-600">Last OFAC error: {status.last_ofac_error}</p>
      ) : null}
      <Button onClick={() => void syncOfac()}>Sync OFAC list</Button>

      <div className="rounded-xl border p-4 space-y-3">
        <h2 className="font-medium">Add manual list entry</h2>
        <div className="grid gap-2 md:grid-cols-4">
          <Input placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
          <select
            className="h-10 rounded-md border bg-background px-3 text-sm"
            value={listType}
            onChange={(e) => setListType(e.target.value as 'block' | 'review')}
          >
            <option value="block">Block</option>
            <option value="review">Review</option>
          </select>
          <Input placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          <Button onClick={() => void addEntry()} disabled={!address.trim()}>
            Save
          </Button>
        </div>
      </div>

      <div className="rounded-xl border">
        <div className="p-4 font-medium">Held inbound payments</div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Invoice</TableHead>
              <TableHead>From</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {holds.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  No payments waiting for review.
                </TableCell>
              </TableRow>
            ) : (
              holds.map((hold) => (
                <Fragment key={hold.id}>
                  <TableRow>
                    <TableCell>
                      #{hold.orderId}
                      <div className="text-xs text-muted-foreground">
                        {hold.cryptoAmount} {hold.crypto}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{hold.fromAddress || '—'}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{hold.amlStatus}</Badge>
                    </TableCell>
                    <TableCell className="text-sm">{hold.amlReason || '—'}</TableCell>
                    <TableCell className="space-x-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={assistId === hold.id}
                        onClick={() => void assistHold(hold.id)}
                      >
                        {assistId === hold.id ? 'Reviewing…' : 'AI note'}
                      </Button>
                      {hold.amlStatus !== 'blocked' ? (
                        <Button size="sm" onClick={() => void decide(hold.id, 'allow')}>
                          Allow
                        </Button>
                      ) : null}
                      <Button size="sm" variant="outline" onClick={() => void decide(hold.id, 'reject')}>
                        Reject
                      </Button>
                    </TableCell>
                  </TableRow>
                  {assistText[hold.id] ? (
                    <TableRow>
                      <TableCell colSpan={5} className="whitespace-pre-wrap text-sm text-muted-foreground">
                        {assistText[hold.id]}
                        <div className="mt-1 text-xs">AI suggestion only. Allow or Reject still requires your click.</div>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="rounded-xl border">
        <div className="space-y-3 p-4">
          <div className="font-medium">Risk list</div>
          <div className="grid gap-2 md:grid-cols-5">
            <Input
              placeholder="Search address"
              value={addressQuery}
              onChange={(e) => setAddressQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyFilters()
              }}
            />
            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={listTypeFilter}
              onChange={(e) => {
                const value = e.target.value
                setListTypeFilter(value)
                setAppliedListType(value)
                setPage(1)
              }}
            >
              <option value="">All types</option>
              <option value="block">Block</option>
              <option value="review">Review</option>
            </select>
            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={sourceFilter}
              onChange={(e) => {
                const value = e.target.value
                setSourceFilter(value)
                setAppliedSource(value)
                setPage(1)
              }}
            >
              <option value="">All sources</option>
              <option value="manual">Manual</option>
              <option value="ofac">OFAC</option>
            </select>
            <Button onClick={applyFilters} disabled={listLoading}>
              Filter
            </Button>
            <Button variant="outline" onClick={resetFilters} disabled={listLoading}>
              Reset
            </Button>
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Address</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Asset</TableHead>
              <TableHead>Reason</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-muted-foreground">
                  {listLoading ? 'Loading list…' : 'No matching list entries.'}
                </TableCell>
              </TableRow>
            ) : (
              entries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="font-mono text-xs">{entry.address}</TableCell>
                  <TableCell>{entry.list_type}</TableCell>
                  <TableCell>{entry.source}</TableCell>
                  <TableCell>{entry.asset_hint || (entry.chain_id ? String(entry.chain_id) : 'Any')}</TableCell>
                  <TableCell>{entry.reason}</TableCell>
                  <TableCell>
                    {entry.source === 'manual' ? (
                      <Button size="sm" variant="outline" onClick={() => void removeEntry(entry.id)}>
                        Remove
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <div className="flex items-center justify-between p-4 text-sm text-muted-foreground">
          <div>
            Total: <span className="font-medium text-foreground">{total}</span> entries
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || listLoading}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <span>
              Page {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || listLoading}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default RiskAdmin
