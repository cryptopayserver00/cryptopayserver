import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { Bell, ChevronDown, Plus, Store } from 'lucide-react'
import { useStorePresistStore } from '@/lib/store/store'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useUserPresistStore } from '@/lib/store/user'
import { useSnackPresistStore } from '@/lib/store/snack'
import { useWalletPresistStore } from '@/lib/store'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { SiteLogo } from '../Logo/SiteLogo'
import { cn } from '@/lib/utils'
import { useShallow } from 'zustand/react/shallow'
import { StoreType } from '@/utils/types'
import { syncWalletForStore } from '@/utils/sync-wallet-for-store'
import { pickPreferredStore, rememberLastStore } from '@/utils/last-store'

interface SidebarHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode
  collapsed?: boolean
}

export const SidebarHeader: React.FC<SidebarHeaderProps> = ({
  className = '',
  collapsed = false,
  ...rest
}) => {
  const router = useRouter()

  const [stores, setStores] = useState<StoreType[]>([])
  const [notificationCount, setNotificationCount] = useState<number>(0)

  const { userId, network, beginProgress, endProgress } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
      network: state.network,
      beginProgress: state.beginProgress,
      endProgress: state.endProgress,
    }))
  )

  const {
    storeId,
    setStoreId,
    setStoreName,
    setStoreCurrency,
    setStorePriceSource,
    setIsStore,
    resetStore,
  } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
      setStoreId: state.setStoreId,
      setStoreName: state.setStoreName,
      setStoreCurrency: state.setStoreCurrency,
      setStorePriceSource: state.setStorePriceSource,
      setIsStore: state.setIsStore,
      resetStore: state.resetStore,
    }))
  )

  const { resetWallet } = useWalletPresistStore(
    useShallow((state) => ({
      resetWallet: state.resetWallet,
    }))
  )

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const currentStore = stores.find((s) => s.id === storeId)

  const getStore = async (currentUserId: number) => {
    try {
      if (currentUserId === 0) return

      const response: any = await axios.get(Http.find_store, {
        params: { user_id: currentUserId },
      })

      if (response?.result) {
        const list: StoreType[] = (response.data ?? []).map((item: any) => ({
          id: item.id,
          name: item.name,
          currency: item.currency,
          priceSource: item.priceSource,
        }))
        setStores(list)

        if (list.length === 0) {
          setNotificationCount(0)
          resetStore()
          resetWallet()
          return
        }

        // Prefer current storeId, then last-used store for this user, then first in list.
        const selected =
          list.find((item) => item.id === storeId) ||
          pickPreferredStore(currentUserId, list) ||
          list[0]
        if (!selected) return
        if (selected.id !== storeId) {
          setStoreId(selected.id)
          setStoreName(selected.name)
          setStoreCurrency(selected.currency)
          setStorePriceSource(selected.priceSource)
        }
        setIsStore(true)
        rememberLastStore(currentUserId, selected.id)
        // Always re-sync wallet from server: logout clears local wallet flags, and a matching
        // storeId alone used to skip this path so newly created wallets looked "gone".
        await syncWalletForStore(selected.id)
      } else {
        setSnackSeverity('error')
        setSnackMessage('Could not load data.')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const getNotification = async (currentStoreId: number, currentNetwork: string) => {
    try {
      if (!currentStoreId) {
        setNotificationCount(0)
        return
      }

      const response: any = await axios.get(Http.find_notification, {
        params: {
          store_id: currentStoreId,
          network: currentNetwork === 'mainnet' ? 1 : 2,
          is_seen: 2,
        },
      })

      if (response?.result) {
        setNotificationCount(response.data?.length || 0)
      } else {
        setSnackSeverity('error')
        setSnackMessage('Could not load data.')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  const onClickStore = async (id: number) => {
    if (!id || id === storeId) return

    const preview = stores.find((item) => item.id === id)
    if (preview) {
      setStoreName(preview.name)
    }
    beginProgress('store')

    try {
      const response: any = await axios.get(Http.find_store_by_id, {
        params: { id },
      })

      if (response?.result) {
        setStoreId(response.data.id)
        setStoreName(response.data.name)
        setStoreCurrency(response.data.currency)
        setStorePriceSource(response.data.priceSource)
        setIsStore(true)
        rememberLastStore(userId, response.data.id)

        await syncWalletForStore(response.data.id)

        setSnackSeverity('success')
        setSnackMessage(`Switched to ${response.data.name}`)
        setSnackOpen(true)

        // Let the overlay paint, then remount route data for the new store.
        await new Promise((resolve) => window.setTimeout(resolve, 450))
        await router.replace(router.asPath, undefined, { scroll: false })
        await new Promise((resolve) => window.setTimeout(resolve, 350))
      } else {
        setSnackSeverity('error')
        setSnackMessage('Cannot find the store, please try again later.')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      endProgress()
    }
  }

  useEffect(() => {
    getStore(userId)
  }, [userId])

  useEffect(() => {
    getNotification(storeId, network)
  }, [storeId, network])

  return (
    <div className={cn('w-full', collapsed ? 'px-2' : 'px-3', className)} {...rest}>
      <div
        className={cn(
          'flex items-center gap-2',
          collapsed ? 'justify-center' : 'justify-between'
        )}
      >
        <SiteLogo
          href="/dashboard"
          collapsed={collapsed}
          size="sm"
          className={collapsed ? '' : 'min-w-0'}
        />

        {!collapsed && stores.length > 0 && (
          <button
            className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none"
            onClick={() => router.push('/notifications')}
            aria-label="Notifications"
          >
            <Bell size={16} />
            {notificationCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                {notificationCount}
              </span>
            )}
          </button>
        )}
      </div>

      {!collapsed && (
        <div className="mt-5">
          {stores.length > 0 ? (
            <DropdownMenu>
              <DropdownMenuTrigger className="flex w-full items-center justify-between rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted focus:outline-none">
                <div className="flex items-center gap-2 truncate">
                  <Store size={16} className="shrink-0 text-muted-foreground" />
                  <span className="truncate">{currentStore?.name || 'Select Store'}</span>
                </div>
                <ChevronDown size={14} className="ml-1 shrink-0 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-[218px]" align="start">
                {stores.map((item) => (
                  <DropdownMenuItem
                    key={item.id}
                    onClick={() => onClickStore(item.id)}
                    className={cn(
                      'cursor-pointer text-xs font-medium',
                      item.id === storeId &&
                        'bg-sky-50 font-semibold text-[#0098e5] dark:bg-sky-950/50 dark:text-sky-300'
                    )}
                  >
                    {item.name}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => router.push('/stores/create')}
                  className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#0098e5] dark:text-sky-300"
                >
                  <Plus size={14} />
                  <span>Create Store</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-auto w-full justify-start gap-2 px-3 py-2 text-xs font-medium"
              onClick={() => router.push('/stores/create')}
            >
              <Plus size={14} className="text-teal-700 dark:text-teal-300" />
              <span>Create Store</span>
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
