import { Button } from '@/components/ui/button'
import { useSnackPresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'
import { useTranslation } from 'react-i18next'

const Forms = () => {
  const { t } = useTranslation()
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('settings.forms.title')}</h3>
        <Button
          onClick={() => {
            setSnackSeverity('warning')
            setSnackMessage(t('settings.forms.noSupport'))
            setSnackOpen(true)
          }}
        >
          {t('settings.forms.createForm')}
        </Button>
      </div>

      <p className="text-sm text-muted-foreground pt-4">{t('settings.forms.noFormsYet')}</p>
    </div>
  )
}

export default Forms