import {
  ArrowUpRight,
  Bell,
  BellOff,
  CheckCheck,
  FileText,
  HandCoins,
  Inbox,
  Settings,
  Store,
  Wallet,
} from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadingBlock } from '@/components/Common/LoadingBlock'
import { PageHeader, PageShell } from '@/components/Layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'

type FilterTab = 'all' | 'unread' | 'read'

interface RowType {
  id: number
  label: string
  message: string
  isSeen: number
  createdAt: string
  url: string
}

const PAGE_SIZE = 20

function formatRelativeTime(isoOrLocale: string): string {
  const date = new Date(isoOrLocale)
  if (Number.isNaN(date.getTime())) return isoOrLocale

  const diffMs = date.getTime() - Date.now()
  const absSec = Math.round(Math.abs(diffMs) / 1000)
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })

  if (absSec < 60) return rtf.format(Math.round(diffMs / 1000), 'second')
  const absMin = Math.round(absSec / 60)
  if (absMin < 60) return rtf.format(Math.round(diffMs / 60000), 'minute')
  const absHr = Math.round(absMin / 60)
  if (absHr < 24) return rtf.format(Math.round(diffMs / 3600000), 'hour')
  const absDay = Math.round(absHr / 24)
  if (absDay < 30) return rtf.format(Math.round(diffMs / 86400000), 'day')
  return date.toLocaleString()
}

function notificationIcon(label: string) {
  const key = label.toLowerCase()
  if (key.includes('invoice') || key.includes('payment request')) return FileText
  if (key.includes('payout') || key.includes('pull payment')) return HandCoins
  if (key.includes('wallet') || key.includes('transaction')) return Wallet
  if (key.includes('account') || key.includes('team') || key.includes('user')) return Store
  return Bell
}

const Notifications = () => {
  return (
    <PageShell className="max-w-3xl">
      <NotificationsPanel />
    </PageShell>
  )
}

export default Notifications

function NotificationsPanel() {
  const { t } = useTranslation()
  const [rows, setRows] = useState<RowType[]>([])
  const [loading, setLoading] = useState(false)
  const [markingAll, setMarkingAll] = useState(false)
  const [filter, setFilter] = useState<FilterTab>('all')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const { network } = useUserPresistStore(
    useShallow((state) => ({
      network: state.network,
    }))
  )

  const { storeId, isStore, storeName } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
      isStore: state.isStore,
      storeName: state.storeName,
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

  const init = async (currentStoreId: number, currentNetwork: string) => {
    if (!currentStoreId) {
      setRows([])
      return
    }

    try {
      setLoading(true)
      const response: any = await axios.get(Http.find_notification, {
        params: {
          store_id: currentStoreId,
          network: currentNetwork === 'mainnet' ? 1 : 2,
        },
      })

      if (response.result) {
        const nextRows: RowType[] = (response.data ?? []).map((item: any) => ({
          id: item.id,
          label: item.label,
          message: item.message,
          isSeen: item.isSeen,
          createdAt: item.createdAt,
          url: item.url,
        }))
        setRows(nextRows)
      } else {
        showSnack('error', 'Could not load notifications.')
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

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [filter])

  const unreadCount = useMemo(() => rows.filter((row) => row.isSeen !== 1).length, [rows])
  const readCount = rows.length - unreadCount

  const filteredRows = useMemo(() => {
    if (filter === 'unread') return rows.filter((row) => row.isSeen !== 1)
    if (filter === 'read') return rows.filter((row) => row.isSeen === 1)
    return rows
  }, [rows, filter])

  const visibleRows = filteredRows.slice(0, visibleCount)
  const hasMore = filteredRows.length > visibleCount

  const onClickSeen = async (id: number, isSeen: number) => {
    try {
      const response: any = await axios.put(Http.update_notification, {
        id,
        is_seen: isSeen === 1 ? 2 : 1,
      })

      if (response.result) {
        setRows((prev) =>
          prev.map((row) => (row.id === id ? { ...row, isSeen: isSeen === 1 ? 2 : 1 } : row))
        )
      } else {
        showSnack('error', response.message || 'Update failed')
      }
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    }
  }

  const onMarkAllRead = async () => {
    const unread = rows.filter((row) => row.isSeen !== 1)
    if (unread.length === 0) return

    try {
      setMarkingAll(true)
      const results = await Promise.all(
        unread.map((row) =>
          axios.put(Http.update_notification, {
            id: row.id,
            is_seen: 1,
          })
        )
      )
      const failed = results.some((item: any) => !item?.result)
      if (failed) {
        showSnack('error', t('notificationsPage.markAllFailed'))
      } else {
        showSnack('success', t('notificationsPage.markAllSuccess'))
      }
      await init(storeId, network)
    } catch (e) {
      showSnack('error', getApiErrorMessage(e))
      console.error(e)
    } finally {
      setMarkingAll(false)
    }
  }

  if (!isStore || !storeId) {
    return (
      <Card className="border-dashed bg-card">
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Store className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <p className="font-medium text-foreground">{t('notificationsPage.noStoreTitle')}</p>
            <p className="text-sm text-muted-foreground">{t('notificationsPage.noStoreDesc')}</p>
          </div>
          <Button asChild className="mt-2">
            <Link href="/stores/create">{t('notificationsPage.createStore')}</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <PageHeader
        title={t('notificationsPage.title')}
        description={
          storeName
            ? t('notificationsPage.descriptionStore', { storeName })
            : t('notificationsPage.description')
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={cn(
                network === 'testnet'
                  ? 'border-amber-300 text-amber-800 dark:border-amber-800 dark:text-amber-200'
                  : 'border-emerald-300 text-emerald-800 dark:border-emerald-800 dark:text-emerald-200'
              )}
            >
              {network === 'testnet' ? t('plugins.testnet') : t('plugins.mainnet')}
            </Badge>
            {unreadCount > 0 ? (
              <Badge className="rounded-full px-2">
                {t('notificationsPage.unread', { count: unreadCount })}
              </Badge>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={markingAll || unreadCount === 0 || loading}
              onClick={() => void onMarkAllRead()}
            >
              <CheckCheck className="h-4 w-4" />
              {markingAll ? t('common.updating') : t('notificationsPage.markAllRead')}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('notificationsPage.settingsAria')}
              asChild
            >
              <Link href="/account?tab=notifications">
                <Settings className="h-5 w-5" />
              </Link>
            </Button>
          </div>
        }
      />

      <Tabs
        value={filter}
        onValueChange={(value) => setFilter(value as FilterTab)}
        className="gap-4"
      >
        <TabsList className="h-auto w-full justify-start gap-1 bg-muted/60 p-1 sm:w-auto">
          <TabsTrigger value="all" className="gap-1.5 px-3">
            {t('notificationsPage.all')}
            <span className="rounded-md bg-background/70 px-1.5 text-[11px] text-muted-foreground tabular-nums dark:bg-background/40">
              {rows.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="unread" className="gap-1.5 px-3">
            {t('notificationsPage.unreadTab')}
            <span className="rounded-md bg-background/70 px-1.5 text-[11px] text-muted-foreground tabular-nums dark:bg-background/40">
              {unreadCount}
            </span>
          </TabsTrigger>
          <TabsTrigger value="read" className="gap-1.5 px-3">
            {t('notificationsPage.readTab')}
            <span className="rounded-md bg-background/70 px-1.5 text-[11px] text-muted-foreground tabular-nums dark:bg-background/40">
              {readCount}
            </span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <Card className="overflow-hidden border-border bg-card shadow-none">
        <CardContent className="p-0">
          {loading && rows.length === 0 ? (
            <LoadingBlock label="Loading notifications…" />
          ) : visibleRows.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-4 py-20 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                {filter === 'unread' ? (
                  <BellOff className="h-5 w-5 text-muted-foreground" />
                ) : (
                  <Inbox className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
              <div className="space-y-1">
                <p className="font-medium text-foreground">
                  {filter === 'all'
                    ? 'No notifications yet'
                    : filter === 'unread'
                      ? 'You are all caught up'
                      : 'No read notifications'}
                </p>
                <p className="text-sm text-muted-foreground">
                  {filter === 'all'
                    ? 'New activity for this store will show up here.'
                    : filter === 'unread'
                      ? 'Unread items will appear in this list.'
                      : 'Switch to All to browse every notification.'}
                </p>
              </div>
              {filter !== 'all' && rows.length > 0 ? (
                <Button variant="outline" size="sm" onClick={() => setFilter('all')}>
                  View all
                </Button>
              ) : null}
            </div>
          ) : (
            <ul
              className={cn(
                'divide-y divide-border',
                loading && 'pointer-events-none opacity-60'
              )}
            >
              {visibleRows.map((row) => {
                const unread = row.isSeen !== 1
                const Icon = notificationIcon(row.label || row.message)
                return (
                  <li
                    key={row.id}
                    className={cn(
                      'group relative px-4 py-4 transition-colors hover:bg-muted/40 sm:px-5',
                      unread && 'bg-sky-50/70 dark:bg-sky-950/25'
                    )}
                  >
                    <div className="flex gap-3">
                      <div className="relative mt-0.5 shrink-0">
                        <div
                          className={cn(
                            'flex h-9 w-9 items-center justify-center rounded-full ring-1 ring-border',
                            unread
                              ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300'
                              : 'bg-muted text-muted-foreground'
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        {unread ? (
                          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-sky-500 ring-2 ring-background dark:bg-sky-400" />
                        ) : null}
                      </div>

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              {row.label ? (
                                <Badge variant="outline" className="font-normal">
                                  {row.label}
                                </Badge>
                              ) : null}
                              <time
                                className="text-xs text-muted-foreground"
                                dateTime={row.createdAt}
                                title={new Date(row.createdAt).toLocaleString()}
                              >
                                {formatRelativeTime(row.createdAt)}
                              </time>
                            </div>
                            <p
                              className={cn(
                                'text-sm leading-relaxed text-foreground',
                                unread && 'font-medium'
                              )}
                            >
                              {row.message}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {row.url ? (
                            <Button variant="outline" size="sm" className="h-8 gap-1.5" asChild>
                              <a href={row.url}>
                                Details
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </a>
                            </Button>
                          ) : null}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-muted-foreground hover:text-foreground"
                            onClick={() => void onClickSeen(row.id, row.isSeen)}
                          >
                            {unread ? 'Mark as read' : 'Mark as unread'}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {hasMore ? (
        <div className="flex justify-center">
          <Button
            variant="outline"
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
          >
            View more
          </Button>
        </div>
      ) : null}

      {!hasMore && filteredRows.length > PAGE_SIZE ? (
        <p className="text-center text-xs text-muted-foreground">
          Showing all {filteredRows.length} notifications
        </p>
      ) : null}
    </>
  )
}
