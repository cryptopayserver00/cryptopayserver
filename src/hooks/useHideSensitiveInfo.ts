import { useUserPresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'
import {
  maskSensitiveAddress,
  maskSensitiveAmount,
  maskSensitiveEmail,
  maskSensitiveText,
} from '@/utils/sensitive'

/** Read the persisted "Hide Sensitive Info" preference and helpers. */
export function useHideSensitiveInfo() {
  const hideSensitiveInfo = useUserPresistStore(
    useShallow((state) => state.userHideSensitiveInfo)
  )

  return {
    hideSensitiveInfo,
    amount: (value: string | number | null | undefined) =>
      maskSensitiveAmount(value, hideSensitiveInfo),
    address: (value: string | null | undefined, hideLength = 6) =>
      maskSensitiveAddress(value, hideSensitiveInfo, hideLength),
    email: (value: string | null | undefined) => maskSensitiveEmail(value, hideSensitiveInfo),
    text: (value: string | null | undefined, visible = 4) =>
      maskSensitiveText(value, hideSensitiveInfo, visible),
  }
}
