import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bell, BellOff } from 'lucide-react'
import { SectionHeader } from '@/components/Common/PageHeader'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { useStorePresistStore } from '@/lib/store'
import { useSnackPresistStore } from '@/lib/store/snack'
import { useUserPresistStore } from '@/lib/store/user'
import { NOTIFICATION, NOTIFICATIONS } from '@/packages/constants'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { useShallow } from 'zustand/react/shallow'
import { GuideChecklist } from '@/components/Guide/GuideChecklist'

const Notification = () => {
  const { t } = useTranslation()
  const [id, setId] = useState<number>(0)
  const [notifications, setNotifications] = useState<NOTIFICATION[]>([])
  const [isUpdating, setIsUpdating] = useState(false)

  const { userId } = useUserPresistStore(
    useShallow((state) => ({
      userId: state.userId,
    }))
  )

  const { storeId, isStore } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
      isStore: state.isStore,
    }))
  )

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  if (!isStore) {
    return <div className="py-20 text-center">{t('account.noStore')}</div>
  }

  const getNotifications = async (userId: number, storeId: number) => {
    try {
      const response: any = await axios.get(Http.find_notification_setting, {
        params: {
          user_id: userId,
          store_id: storeId,
        },
      })

      if (response.result) {
        const notificationIdsArray = response.data.notifications
          .split(',')
          .map((id: any) => Number(id.trim()))

        const ns: NOTIFICATION[] = NOTIFICATIONS.map((item: NOTIFICATION) => ({
          id: item.id,
          title: item.title,
          description: item.description,
          status: notificationIdsArray.includes(item.id),
        }))

        setNotifications(ns)
        setId(response.data.id)
      } else {
        setNotifications([])
        setSnackSeverity('error')
        setSnackMessage(t('account.notifications.loadFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    }
  }

  useEffect(() => {
    getNotifications(userId, storeId)
  }, [userId, storeId])

  async function handleChangeNotification(itemId: number) {
    try {
      if (!id) {
        setSnackSeverity('error')
        setSnackMessage(t('account.notifications.readOnlyRole'))
        setSnackOpen(true)
        return
      }
      setIsUpdating(true)
      let ids: number[] = []

      if (itemId === 0) {
        ids = []
      } else {
        if (!notifications.length) return

        const next = notifications.map((item) =>
          item.id === itemId ? { ...item, status: !item.status } : item
        )
        setNotifications(next)
        ids = next.filter((item) => item.status).map((item) => item.id)
      }

      const response: any = await axios.put(Http.update_notification_setting, {
        id: id,
        notifications: ids.join(','),
      })

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(t('common.updatedSuccessfully'))
        setSnackOpen(true)
        await getNotifications(userId, storeId)
      } else {
        setSnackSeverity('error')
        setSnackMessage(t('account.notifications.loadFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
      console.error(e)
    } finally {
      setIsUpdating(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <SectionHeader
        title={t('account.notifications.title')}
        description={t('account.notifications.description')}
      />

      <GuideChecklist
        guideId="account-notifications"
        storeId={storeId}
        compact
        title={t('account.notifications.guideTitle')}
        description={t('account.notifications.guideDescription')}
        steps={[
          {
            id: 'security',
            title: t('account.notifications.guideSecurity'),
            description: t('account.notifications.guideSecurityDesc'),
            markable: true,
          },
          {
            id: 'invoice',
            title: t('account.notifications.guideInvoice'),
            description: t('account.notifications.guideInvoiceDesc'),
            markable: true,
          },
          {
            id: 'escrow',
            title: t('account.notifications.guideEscrow'),
            description: t('account.notifications.guideEscrowDesc'),
            markable: true,
          },
          {
            id: 'email',
            title: t('account.notifications.guideEmail'),
            href: '/settings?tab=emails',
            markable: true,
          },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Bell className="h-4 w-4" />
            {t('account.notifications.events')}
          </CardTitle>
          <CardDescription>{t('account.notifications.eventsDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1">
          {notifications && notifications.length > 0 ? (
            notifications.map((item: NOTIFICATION, index) => (
              <div key={item.id}>
                {index > 0 && <Separator className="my-1" />}
                <div className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0 space-y-0.5">
                    <Label
                      htmlFor={`notif-${item.id}`}
                      className="text-sm font-medium cursor-pointer"
                    >
                      {item.title}
                    </Label>
                    {item.description ? (
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {item.description}
                      </p>
                    ) : null}
                  </div>
                  <Switch
                    id={`notif-${item.id}`}
                    checked={item.status}
                    disabled={isUpdating || !id}
                    onCheckedChange={() => handleChangeNotification(item.id)}
                  />
                </div>
              </div>
            ))
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t('account.notifications.noSettings')}
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardContent className="pt-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-medium">{t('account.notifications.disableAllTitle')}</p>
              <p className="text-sm text-muted-foreground">{t('account.notifications.disableAllDesc')}</p>
            </div>
            <Button
              variant="destructive"
              onClick={() => handleChangeNotification(0)}
              disabled={isUpdating}
              className="gap-2 shrink-0"
            >
              <BellOff className="h-4 w-4" />
              {isUpdating ? t('common.updating') : t('account.notifications.disableAll')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export default Notification
