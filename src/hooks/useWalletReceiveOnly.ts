import { useEffect, useState } from 'react'
import axios from '@/utils/http/axios'
import { Http } from '@/utils/http/http'
import { useWalletPresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'

export function useWalletReceiveOnly() {
  const { walletId } = useWalletPresistStore(
    useShallow((state) => ({
      walletId: state.walletId,
    }))
  )
  const [loading, setLoading] = useState(Boolean(walletId))
  const [receiveOnly, setReceiveOnly] = useState(false)
  const [kind, setKind] = useState('hd')
  const [hardwareVendor, setHardwareVendor] = useState('')

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      if (!walletId) {
        setReceiveOnly(false)
        setKind('hd')
        setHardwareVendor('')
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        const response: any = await axios.get(Http.find_wallet_by_id, {
          params: { id: walletId },
        })
        if (cancelled) return
        if (response.result && response.data) {
          setKind(String(response.data.kind || 'hd'))
          setHardwareVendor(String(response.data.hardwareVendor || ''))
          setReceiveOnly(
            Boolean(
              response.data.receiveOnly ||
                response.data.kind === 'hardware' ||
                response.data.kind === 'watch_only'
            )
          )
        } else {
          setReceiveOnly(false)
        }
      } catch {
        if (!cancelled) setReceiveOnly(false)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [walletId])

  return { loading, receiveOnly, kind, hardwareVendor, walletId }
}
