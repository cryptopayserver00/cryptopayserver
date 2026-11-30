import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import {
  BookUser,
  Check,
  Copy,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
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
import { ManagePageHeader } from '@/components/Wallets/Manage/ManagePageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { FindChainIdsByChainNames, FindChainNamesByChains } from '@/utils/web3'
import { CHAINNAMES } from '@/packages/constants/blockchain'
import { GetImgSrcByChain } from '@/utils/qrcode'
import { useShallow } from 'zustand/react/shallow'
import { AddressBookRowType } from '@/utils/types'
import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { useHideSensitiveInfo } from '@/hooks/useHideSensitiveInfo'
import { cn } from '@/lib/utils'

type ChainGroup = {
  chainId: number
  chainName: string
  items: AddressBookRowType[]
}

const ManageAddressBook = () => {
  const [rows, setRows] = useState<AddressBookRowType[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [chainFilter, setChainFilter] = useState<string>('all')
  const [copiedId, setCopiedId] = useState<number>(0)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const [selectId, setSelectId] = useState<number>(0)
  const [pendingDeleteId, setPendingDeleteId] = useState<number>(0)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [chainName, setChainName] = useState<CHAINNAMES>()

  const { address: maskAddress } = useHideSensitiveInfo()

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

  const showSnack = (severity: 'success' | 'error', message: string) => {
    setSnackSeverity(severity)
    setSnackMessage(message)
    setSnackOpen(true)
  }

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((row) => {
      const rowChain = FindChainNamesByChains(row.chainId) || String(row.chainId)
      if (chainFilter !== 'all' && rowChain !== chainFilter) return false
      if (!q) return true
      return (
        row.name.toLowerCase().includes(q) ||
        row.address.toLowerCase().includes(q) ||
        rowChain.toLowerCase().includes(q)
      )
    })
  }, [rows, query, chainFilter])

  const groups = useMemo<ChainGroup[]>(() => {
    const map = new Map<number, ChainGroup>()
    for (const item of filteredRows) {
      const existing = map.get(item.chainId)
      if (existing) {
        existing.items.push(item)
        continue
      }
      map.set(item.chainId, {
        chainId: item.chainId,
        chainName: FindChainNamesByChains(item.chainId) || `Chain ${item.chainId}`,
        items: [item],
      })
    }
    return Array.from(map.values()).sort((a, b) => a.chainName.localeCompare(b.chainName))
  }, [filteredRows])

  const chainOptions = useMemo(() => {
    const names = new Set<string>()
    for (const row of rows) {
      const n = FindChainNamesByChains(row.chainId)
      if (n) names.add(n)
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b))
  }, [rows])

  const pendingDelete = rows.find((r) => r.id === pendingDeleteId)

  const onClickDelete = async (id: number) => {
    if (!id) {
      showSnack('error', 'Nothing selected')
      return
    }

    try {
      setDeleting(true)
      const response: any = await axios.put(Http.delete_address_book_by_id, { id })

      if (response.result) {
        await init(storeId, network)
        handleClose()
        setPendingDeleteId(0)
        showSnack('success', 'Address deleted')
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setDeleting(false)
    }
  }

  const onClickConfirm = async () => {
    if (!name.trim()) {
      showSnack('error', 'Please enter a valid name')
      return
    }
    if (!address.trim()) {
      showSnack('error', 'Please enter a valid address')
      return
    }
    if (!chainName) {
      showSnack('error', 'Please select a network')
      return
    }

    try {
      setSaving(true)
      if (selectId && selectId > 0) {
        const response: any = await axios.put(Http.update_address_book_by_id, {
          id: selectId,
          name: name.trim(),
          address: address.trim(),
          chain_id: FindChainIdsByChainNames(chainName),
          network: network === 'mainnet' ? 1 : 2,
        })

        if (response.result) {
          await init(storeId, network)
          handleClose()
          showSnack('success', 'Updated successfully')
        } else {
          showSnack(
            'error',
            response.message || 'Update failed — incorrect address or already exists'
          )
        }
      } else {
        const response: any = await axios.post(Http.create_address_book, {
          user_id: userId,
          store_id: storeId,
          chain_id: FindChainIdsByChainNames(chainName),
          network: network === 'mainnet' ? 1 : 2,
          name: name.trim(),
          address: address.trim(),
        })

        if (response.result && response.data.id) {
          await init(storeId, network)
          handleClose()
          showSnack('success', 'Created successfully!')
        } else {
          showSnack(
            'error',
            response.message || 'Creation failed — incorrect address or already exists'
          )
        }
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setSaving(false)
    }
  }

  const handleOpen = () => setOpen(true)

  const handleClose = () => {
    setName('')
    setAddress('')
    setChainName(undefined)
    setSelectId(0)
    setOpen(false)
  }

  const openEdit = (item: AddressBookRowType) => {
    setSelectId(item.id)
    setName(item.name)
    setAddress(item.address)
    setChainName(FindChainNamesByChains(item.chainId))
    handleOpen()
  }

  const copyAddress = async (item: AddressBookRowType) => {
    try {
      await navigator.clipboard.writeText(item.address)
      setCopiedId(item.id)
      window.setTimeout(() => setCopiedId((cur) => (cur === item.id ? 0 : cur)), 1600)
    } catch {
      showSnack('error', 'Could not copy address')
    }
  }

  const init = async (storeIdValue: number, networkValue: string) => {
    try {
      setLoading(true)
      if (!storeIdValue) {
        setRows([])
        return
      }

      const response: any = await axios.get(Http.find_address_book, {
        params: { store_id: storeIdValue, network: networkValue === 'mainnet' ? 1 : 2 },
      })
      if (response.result) {
        const nextRows: AddressBookRowType[] = (response.data ?? []).map((item: any) => ({
          id: item.id,
          chainId: item.chainId,
          isMainnet: item.network === 1,
          name: item.name,
          address: item.address,
        }))
        setRows(nextRows)
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void init(storeId, network)
  }, [storeId, network])

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <ManagePageHeader
        title="Address book"
        description="Save frequent payout and send destinations for this store."
        actions={
          <Button
            onClick={() => {
              handleClose()
              handleOpen()
            }}
            disabled={loading}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Add address
          </Button>
        }
      />

      {loading && rows.length === 0 ? <LoadingBlock label="Loading address book…" /> : null}

      {!loading || rows.length > 0 ? (
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, address, or network"
              className="pl-9"
              aria-label="Search address book"
            />
          </div>
          <Select value={chainFilter} onValueChange={setChainFilter}>
            <SelectTrigger className="w-full sm:w-[180px]" aria-label="Filter by network">
              <SelectValue placeholder="All networks" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All networks</SelectItem>
              {chainOptions.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      {!loading && rows.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-4 py-14 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <BookUser className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-foreground">No saved addresses yet</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            Add destinations you use often to speed up sends and payouts.
          </p>
          <Button
            className="mt-5 gap-1.5"
            onClick={() => {
              handleClose()
              handleOpen()
            }}
          >
            <Plus className="h-4 w-4" />
            Add address
          </Button>
        </div>
      ) : null}

      {!loading && rows.length > 0 && filteredRows.length === 0 ? (
        <div className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
          No addresses match your search.
          <button
            type="button"
            className="ml-1 font-medium text-foreground underline-offset-2 hover:underline"
            onClick={() => {
              setQuery('')
              setChainFilter('all')
            }}
          >
            Clear filters
          </button>
        </div>
      ) : null}

      {filteredRows.length > 0 ? (
        <div className={cn('space-y-5', loading && 'pointer-events-none opacity-60')}>
          <p className="text-xs text-muted-foreground">
            Showing {filteredRows.length} of {rows.length} address
            {rows.length === 1 ? '' : 'es'}
          </p>

          {groups.map((group) => (
            <section key={group.chainId} className="space-y-2">
              <div className="flex items-center gap-2 px-0.5">
                <Image
                  src={GetImgSrcByChain(group.chainId)}
                  alt=""
                  width={18}
                  height={18}
                  className="h-[18px] w-[18px]"
                />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.chainName}
                </h2>
                <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                  {group.items.length}
                </Badge>
              </div>

              <ul className="overflow-hidden rounded-xl border border-border bg-card divide-y divide-border">
                {group.items.map((item) => {
                  const displayAddress = maskAddress(item.address, 8)
                  const copied = copiedId === item.id
                  return (
                    <li
                      key={item.id}
                      className="group flex items-start gap-3 px-3 py-3 transition-colors hover:bg-muted/40 sm:items-center sm:px-4"
                    >
                      <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted ring-1 ring-border sm:mt-0">
                        <Image
                          src={GetImgSrcByChain(item.chainId)}
                          alt=""
                          width={22}
                          height={22}
                          className="h-[22px] w-[22px]"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-medium text-foreground">{item.name}</p>
                          <Badge variant="outline" className="hidden h-5 px-1.5 text-[10px] sm:inline-flex">
                            {group.chainName}
                          </Badge>
                        </div>
                        <button
                          type="button"
                          title={item.address}
                          onClick={() => void copyAddress(item)}
                          className="mt-1 flex max-w-full items-center gap-1.5 rounded-md text-left font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
                        >
                          <span className="truncate">{displayAddress}</span>
                          {copied ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                          )}
                        </button>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          aria-label={`Edit ${item.name}`}
                          onClick={() => openEdit(item)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => setPendingDeleteId(item.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      ) : null}

      <AlertDialog
        open={pendingDeleteId > 0}
        onOpenChange={(next) => {
          if (!next) setPendingDeleteId(0)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete address?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete ? (
                <>
                  Remove <strong>{pendingDelete.name}</strong> (
                  <span className="font-mono text-xs">
                    {maskAddress(pendingDelete.address, 6)}
                  </span>
                  ) from your address book. You can add it again later.
                </>
              ) : (
                'This removes the saved address from your address book. You can add it again later.'
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault()
                void onClickDelete(pendingDeleteId)
              }}
            >
              {deleting ? 'Deleting…' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={open} onOpenChange={(o) => (o ? handleOpen() : handleClose())}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selectId ? 'Edit address' : 'Add address'}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="ab-name">Name</Label>
              <Input
                id="ab-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Treasury, Exchange hot wallet"
                maxLength={20}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ab-address">Address</Label>
              <Input
                id="ab-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Paste destination address"
                className="font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <Label>Network</Label>
              <Select value={chainName} onValueChange={(v) => setChainName(v as CHAINNAMES)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select the network" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(CHAINNAMES).map((item, index) => (
                    <SelectItem value={item[1]} key={index}>
                      {item[1]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={handleClose} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void onClickConfirm()} disabled={saving}>
              {saving ? 'Saving…' : selectId ? 'Save changes' : 'Add address'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default ManageAddressBook
