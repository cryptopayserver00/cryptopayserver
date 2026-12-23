import React, { useCallback, useEffect, useState } from 'react'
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Copy, Eye, EyeOff, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react'
import { useSnackPresistStore } from '@/lib/store'
import type { NodeWalletAddressItem } from '@/packages/web3/block_scan'

const PAGE_SIZE = 20

const NodeAddressesAdmin = () => {
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore()

  const [items, setItems] = useState<NodeWalletAddressItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [forbidden, setForbidden] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  // Filters
  const [addressQuery, setAddressQuery] = useState('')
  const [chainIdQuery, setChainIdQuery] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [accountRefQuery, setAccountRefQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'0' | '1' | '2'>('0')

  // Mutation state
  const [mutatingId, setMutatingId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<NodeWalletAddressItem | null>(null)

  const notify = useCallback(
    (severity: 'success' | 'error' | 'info' | 'warning', message: string) => {
      setSnackSeverity(severity)
      setSnackMessage(message)
      setSnackOpen(true)
    },
    [setSnackMessage, setSnackOpen, setSnackSeverity]
  )

  const fetchAddresses = useCallback(
    async (targetPage: number) => {
      setLoading(true)
      setErrorMsg('')
      try {
        const params: Record<string, any> = {
          page: targetPage,
          page_size: PAGE_SIZE,
        }
        if (addressQuery.trim()) params.address = addressQuery.trim()
        if (chainIdQuery.trim()) params.chain_id = Number(chainIdQuery.trim()) || undefined
        if (sourceFilter) params.source = sourceFilter
        if (accountRefQuery.trim()) params.account_ref = accountRefQuery.trim()
        if (statusFilter !== '0') params.status = Number(statusFilter)

        const resp: any = await axios.get('/api/admin/node/addresses', { params })
        if (resp?.result && resp?.data) {
          setForbidden(false)
          setItems(Array.isArray(resp.data.wallets) ? resp.data.wallets : [])
          setTotal(Number(resp.data.total || 0))
          setPage(Number(resp.data.page || targetPage))
        } else {
          setErrorMsg(resp?.message || 'Failed to load node addresses')
        }
      } catch (e: any) {
        const status = e?.response?.status
        if (status === 401 || status === 403) {
          setForbidden(true)
        } else {
          setErrorMsg(e?.response?.data?.message || e?.message || 'Failed to load node addresses')
        }
      } finally {
        setLoading(false)
      }
    },
    [accountRefQuery, addressQuery, chainIdQuery, sourceFilter, statusFilter]
  )

  useEffect(() => {
    fetchAddresses(1)
  }, [fetchAddresses])

  const handleToggleWatch = async (item: NodeWalletAddressItem) => {
    const nextStatus: 1 | 2 = item.status === 1 ? 2 : 1
    setMutatingId(item.id)
    try {
      const resp: any = await axios.post('/api/admin/node/address_status', {
        id: item.id,
        chain_id: item.chain_id,
        address: item.address,
        status: nextStatus,
      })
      if (resp?.result) {
        notify(
          'success',
          nextStatus === 2 ? 'Address unwatched successfully' : 'Address watching resumed'
        )
        await fetchAddresses(page)
      } else {
        notify('error', resp?.message || 'Failed to update watch status')
      }
    } catch (e: any) {
      notify('error', e?.response?.data?.message || e?.message || 'Failed to update watch status')
    } finally {
      setMutatingId(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)
    setMutatingId(target.id)
    try {
      const resp: any = await axios.post('/api/admin/node/delete_address', {
        id: target.id,
        chain_id: target.chain_id,
        address: target.address,
      })
      if (resp?.result) {
        notify('success', 'Address deleted from Node')
        await fetchAddresses(page)
      } else {
        notify('error', resp?.message || 'Failed to delete address')
      }
    } catch (e: any) {
      notify('error', e?.response?.data?.message || e?.message || 'Failed to delete address')
    } finally {
      setMutatingId(null)
    }
  }

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      notify('success', 'Copied to clipboard')
    } catch {
      notify('error', 'Failed to copy')
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  if (forbidden) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 flex items-start gap-4">
          <ShieldAlert className="h-6 w-6 text-destructive shrink-0 mt-0.5" />
          <div>
            <h1 className="text-lg font-semibold">Platform Administrator Access Required</h1>
            <p className="text-sm text-muted-foreground mt-1">
              You do not have permission to view or manage Node watched addresses.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Node Watched Addresses</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Platform administrator console to list, unwatch/resume, and delete all addresses registered in Node.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => fetchAddresses(page)}
          disabled={loading}
          className="self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <Input
          placeholder="Filter by address..."
          value={addressQuery}
          onChange={(e) => setAddressQuery(e.target.value)}
        />
        <Input
          placeholder="Chain ID (e.g. 1, 102)"
          value={chainIdQuery}
          onChange={(e) => setChainIdQuery(e.target.value)}
        />
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">All Sources</option>
          <option value="cps">CPS</option>
          <option value="deshop">DeShop</option>
          <option value="manual">Manual</option>
        </select>
        <Input
          placeholder="Account Ref..."
          value={accountRefQuery}
          onChange={(e) => setAccountRefQuery(e.target.value)}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as '0' | '1' | '2')}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="0">All Statuses</option>
          <option value="1">Watching</option>
          <option value="2">Unwatched</option>
        </select>
        <Button onClick={() => fetchAddresses(1)} disabled={loading}>
          Search
        </Button>
      </div>

      {errorMsg && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMsg}
        </div>
      )}

      {/* Table */}
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[70px]">ID</TableHead>
              <TableHead>Chain</TableHead>
              <TableHead>Address</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Account Ref</TableHead>
              <TableHead>Watch From</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  {loading ? 'Loading...' : 'No watched addresses found.'}
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => {
                const isWatching = item.status === 1
                const busy = mutatingId === item.id
                return (
                  <TableRow key={item.id}>
                    <TableCell className="font-mono text-xs">{item.id}</TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      <div className="font-medium">{item.network_name || '-'}</div>
                      <div className="text-muted-foreground">#{item.chain_id}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      <div className="flex items-center gap-1.5 max-w-[320px]">
                        <span className="truncate" title={item.address}>
                          {item.address}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(item.address)}
                          className="text-muted-foreground hover:text-foreground shrink-0"
                          title="Copy address"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </TableCell>
                    <TableCell>
                      {item.source ? (
                        <Badge
                          variant="outline"
                          className={
                            item.source === 'cps'
                              ? 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                              : item.source === 'deshop'
                                ? 'border-purple-500/40 bg-purple-500/10 text-purple-600 dark:text-purple-400'
                                : 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                          }
                        >
                          {item.source.toUpperCase()}
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {item.account_ref || '-'}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {item.watch_from_height || 0}
                    </TableCell>
                    <TableCell>
                      {isWatching ? (
                        <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                          Watching
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Unwatched</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => handleToggleWatch(item)}
                      >
                        {isWatching ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5 mr-1.5" />
                            Unwatch
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5 mr-1.5" />
                            Watch
                          </>
                        )}
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={busy}
                        onClick={() => setDeleteTarget(item)}
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                        Delete
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <div>
          Total: <span className="font-medium text-foreground">{total}</span> addresses
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => fetchAddresses(page - 1)}
          >
            Previous
          </Button>
          <span>
            Page {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => fetchAddresses(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      {/* Delete confirmation */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Watched Address?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove{' '}
              <span className="font-mono font-medium text-foreground">{deleteTarget?.address}</span>{' '}
              (Chain #{deleteTarget?.chain_id}) from Node database and Redis watch set. Incoming transactions to
              this address will no longer be detected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default NodeAddressesAdmin
