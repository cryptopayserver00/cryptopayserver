import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader } from '@/components/Common/PageHeader'
import { ACCOUNT_TAB_DATAS } from '@/packages/constants'
import MainAccount from './Account'
import ApiKey from './Apikey'
import Authentication from './Authentication'
import LoginCodes from './LoginCodes'
import Notification from './Notification'
import Password from './Password'

const Account = () => {
  const router = useRouter()
  const { tab } = router.query
  const [value, setValue] = useState('0')

  const handleChange = (newValue: string) => {
    const tabId = Object.values(ACCOUNT_TAB_DATAS).find(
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
    const tabId = Object.values(ACCOUNT_TAB_DATAS).find((item) => item.tabId === tab)?.id
    setValue(String(tabId ?? 0))
  }, [tab])

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Account"
        description="Manage your profile, security, API keys, and notification preferences."
      />

      <Tabs value={value} onValueChange={handleChange} className="w-full">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-none border-b bg-transparent p-0">
          {ACCOUNT_TAB_DATAS.map((item) => (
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
            <MainAccount />
          </TabsContent>
          <TabsContent value="1" className="mt-0 focus-visible:outline-none">
            <Password />
          </TabsContent>
          <TabsContent value="2" className="mt-0 focus-visible:outline-none">
            <Authentication />
          </TabsContent>
          <TabsContent value="3" className="mt-0 focus-visible:outline-none">
            <ApiKey />
          </TabsContent>
          <TabsContent value="4" className="mt-0 focus-visible:outline-none">
            <Notification />
          </TabsContent>
          <TabsContent value="5" className="mt-0 focus-visible:outline-none">
            <LoginCodes />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}

export default Account
