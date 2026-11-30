import { useEffect } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { applyDocumentTheme, type UserTheme } from '@/lib/theme'
import { useUserPresistStore } from '@/lib/store/user'

/**
 * Keeps <html class="dark"> in sync with persisted userTheme (+ system preference for auto).
 */
export function ThemeSync() {
  const { userTheme } = useUserPresistStore(
    useShallow((state) => ({
      userTheme: state.userTheme as UserTheme,
    }))
  )

  useEffect(() => {
    applyDocumentTheme(userTheme)

    if (userTheme !== 'auto') return

    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyDocumentTheme('auto')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [userTheme])

  return null
}

export default ThemeSync
