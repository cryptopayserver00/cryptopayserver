import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/Common/PageHeader'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ACCOUNT_TAB_DATAS, ACCOUNT_TAB_GROUPS } from '@/packages/constants'
import MainAccount from './Account'
import ApiKey from './Apikey'
import Authentication from './Authentication'
import LoginCodes from './LoginCodes'
import Notification from './Notification'
import Password from './Password'
import { cn } from '@/lib/utils'

const TAB_PANELS: Record<number, React.ReactNode> = {
  0: <MainAccount />,
  1: <Password />,
  2: <Authentication />,
  3: <ApiKey />,
  4: <Notification />,
  5: <LoginCodes />,
}

const GROUP_LABEL_KEYS: Record<string, string> = {
  Profile: 'account.tabs.groupProfile',
  Security: 'account.tabs.groupSecurity',
  Developer: 'account.tabs.groupDeveloper',
  Preferences: 'account.tabs.groupPreferences',
}

const Account = () => {
  const router = useRouter()
  const { t } = useTranslation()
  const { tab } = router.query
  const [activeId, setActiveId] = useState(0)

  const tabById = useMemo(() => {
    const map = new Map<number, (typeof ACCOUNT_TAB_DATAS)[number]>()
    for (const item of ACCOUNT_TAB_DATAS) map.set(item.id, item)
    return map
  }, [])

  const tabTitle = (tabId: string, fallback: string) => {
    const key = `account.tabs.${tabId}`
    const translated = t(key)
    return translated === key ? fallback : translated
  }

  const navigateToTab = (id: number) => {
    const tabId = tabById.get(id)?.tabId
    if (!tabId) return
    setActiveId(id)
    router.replace(
      {
        pathname: router.pathname,
        query: { ...router.query, tab: tabId },
      },
      undefined,
      { shallow: true }
    )
  }

  useEffect(() => {
    if (!tab) return
    const matched = ACCOUNT_TAB_DATAS.find((item) => item.tabId === tab)
    setActiveId(matched?.id ?? 0)
  }, [tab])

  const activeItem = tabById.get(activeId)
  const activeTitle = activeItem
    ? tabTitle(activeItem.tabId, activeItem.title)
    : t('account.tabs.account')

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader title={t('account.tabs.pageTitle')} description={t('account.tabs.pageDesc')} />

      <div className="mb-4 md:hidden">
        <Select value={String(activeId)} onValueChange={(v) => navigateToTab(Number(v))}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder={t('account.tabs.chooseSection')} />
          </SelectTrigger>
          <SelectContent>
            {ACCOUNT_TAB_GROUPS.map((group) => (
              <div key={group.label}>
                <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                  {t(GROUP_LABEL_KEYS[group.label] || group.label)}
                </div>
                {group.tabIds.map((id) => {
                  const item = tabById.get(id)
                  if (!item) return null
                  return (
                    <SelectItem key={item.id} value={String(item.id)}>
                      {tabTitle(item.tabId, item.title)}
                    </SelectItem>
                  )
                })}
              </div>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-8 md:flex-row md:gap-10">
        <aside className="hidden w-52 shrink-0 md:block lg:w-56">
          <nav className="sticky top-6 space-y-6" aria-label={t('account.tabs.sections')}>
            {ACCOUNT_TAB_GROUPS.map((group) => (
              <div key={group.label} className="space-y-1">
                <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {t(GROUP_LABEL_KEYS[group.label] || group.label)}
                </p>
                <ul className="space-y-0.5">
                  {group.tabIds.map((id) => {
                    const item = tabById.get(id)
                    if (!item) return null
                    const selected = activeId === item.id
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => navigateToTab(item.id)}
                          className={cn(
                            'w-full rounded-md px-2.5 py-2 text-left text-sm transition-colors',
                            selected
                              ? 'bg-muted font-medium text-foreground'
                              : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                          )}
                        >
                          {tabTitle(item.tabId, item.title)}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        <div className="min-w-0 flex-1">
          <p className="mb-4 text-sm font-medium text-muted-foreground md:hidden">{activeTitle}</p>
          {TAB_PANELS[activeId] ?? null}
        </div>
      </div>
    </div>
  )
}

export default Account
