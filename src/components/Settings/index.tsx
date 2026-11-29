import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader } from '@/components/Common/PageHeader'
import AccessToken from './AccessToken'
import Checkout from './Checkout'
import Emails from './Email'
import Forms from './Forms'
import General from './General'
import Payout from './Payout'
import Rates from './Rates'
import Roles from './Roles'
import Users from './Users'
import Webhooks from './Webhooks'
import { SETTING_TAB_DATAS } from '@/packages/constants'
import { useStorePresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'

const Settings = () => {
  const router = useRouter()
  const { tab } = router.query
  const [value, setValue] = useState('0')

  const { storeName } = useStorePresistStore(
    useShallow((state) => ({
      storeName: state.storeName,
    }))
  )

  const handleTabChange = (newValue: string) => {
    const tabId = Object.values(SETTING_TAB_DATAS).find(
      (item) => item.id === Number(newValue)
    )?.tabId

    router.replace({
      pathname: router.pathname,
      query: { ...router.query, tab: tabId },
    })

    setValue(newValue)
  }

  useEffect(() => {
    if (!tab) return
    const tabId = Object.values(SETTING_TAB_DATAS).find((item) => item.tabId === tab)?.id
    setValue(String(tabId ?? 0))
  }, [tab])

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Store settings"
        description={
          storeName
            ? `Configure checkout, access, and integrations for ${storeName}.`
            : 'Configure checkout, access, and integrations for the current store.'
        }
      />

      <Tabs value={value} onValueChange={handleTabChange} className="w-full">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-none border-b bg-transparent p-0">
          {SETTING_TAB_DATAS.map((item) => (
            <TabsTrigger
              key={item.id}
              value={String(item.id)}
              className="rounded-none border-b-2 border-transparent bg-transparent px-4 py-2.5 text-sm font-medium text-muted-foreground shadow-none transition-colors data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              {item.title}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="mt-6">
          <TabsContent value="0" className="mt-0 focus-visible:outline-none">
            <General />
          </TabsContent>
          <TabsContent value="1" className="mt-0 focus-visible:outline-none">
            <Rates />
          </TabsContent>
          <TabsContent value="2" className="mt-0 focus-visible:outline-none">
            <Checkout />
          </TabsContent>
          <TabsContent value="3" className="mt-0 focus-visible:outline-none">
            <AccessToken />
          </TabsContent>
          <TabsContent value="4" className="mt-0 focus-visible:outline-none">
            <Users />
          </TabsContent>
          <TabsContent value="5" className="mt-0 focus-visible:outline-none">
            <Roles />
          </TabsContent>
          <TabsContent value="6" className="mt-0 focus-visible:outline-none">
            <Webhooks />
          </TabsContent>
          <TabsContent value="7" className="mt-0 focus-visible:outline-none">
            <Payout />
          </TabsContent>
          <TabsContent value="8" className="mt-0 focus-visible:outline-none">
            <Emails />
          </TabsContent>
          <TabsContent value="9" className="mt-0 focus-visible:outline-none">
            <Forms />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}

export default Settings
