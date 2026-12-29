import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { COINS } from '@/packages/constants/blockchain/coin'
import type { OrderType } from '@/utils/types'

const baseUsdc = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
const markets = {
  swap: 'https://www.bitpont.com/swap/base/eth/usdc/#swap-workspace',
  bridge: 'https://www.bitpont.com/bridge/arbitrum/usdc/base/usdc/#bridgeTicket',
} as const

type Invoice = Pick<
  OrderType,
  | 'orderId'
  | 'network'
  | 'chainId'
  | 'crypto'
  | 'cryptoDecimals'
  | 'cryptoAmount'
  | 'orderStatus'
  | 'paid'
  | 'hash'
  | 'expirationAt'
  | 'destinationAddress'
>

type Props = {
  order: Invoice
  contract?: string
  refresh: () => Promise<Invoice | undefined>
}

// A Processing invoice can already have a payment. Only paid=2 is unpaid.
export function isBaseUsdcInvoice(order: Invoice, contract?: string) {
  return (
    order.network === 1 &&
    order.chainId === CHAINS.BASE &&
    order.crypto === COINS.USDC &&
    order.cryptoDecimals === 6 &&
    contract?.toLowerCase() === baseUsdc &&
    order.orderStatus === 'Processing' &&
    order.paid === 2 &&
    !order.hash &&
    /^0x[0-9a-fA-F]{40}$/.test(order.destinationAddress) &&
    !/^0x0{40}$/.test(order.destinationAddress) &&
    order.destinationAddress.toLowerCase() !== baseUsdc &&
    typeof order.cryptoAmount === 'string' &&
    /^(0|[1-9]\d*)(\.\d{1,6})?$/.test(order.cryptoAmount) &&
    /[1-9]/.test(order.cryptoAmount)
  )
}

export async function verifyFundingWindow({ order, contract, refresh }: Props) {
  const started = Date.now()
  const until = Math.min(Date.parse(order.expirationAt), started + 15_000)
  if (!(until > started) || !isBaseUsdcInvoice(order, contract)) return
  const fresh = await refresh()
  if (
    fresh &&
    isBaseUsdcInvoice(fresh, contract) &&
    fresh.orderId === order.orderId &&
    fresh.destinationAddress === order.destinationAddress &&
    fresh.cryptoAmount === order.cryptoAmount &&
    fresh.expirationAt === order.expirationAt &&
    Date.now() < until
  )
    return until
}

export function UsdcFundingHelp(props: Props) {
  const { t } = useTranslation()
  const { order, contract } = props
  const [checked, setChecked] = useState<{ order: Invoice; until: number }>()
  const [lastOrder, setLastOrder] = useState(order)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const generation = useRef(0)

  useEffect(() => {
    generation.current++
    const clear = () => {
      generation.current++
      setChecked(undefined)
      setPending(false)
    }
    const timer = checked && setTimeout(clear, checked.until - Date.now())
    document.addEventListener('visibilitychange', clear)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', clear)
    }
  }, [checked, order])

  // A poll supersedes both the previous lookup and its result.
  if (lastOrder !== order) {
    setLastOrder(order)
    setChecked(undefined)
    setPending(false)
    setFailed(false)
  }
  if (!isBaseUsdcInvoice(order, contract)) return null

  async function check() {
    const attempt = ++generation.current
    setFailed(false)
    setPending(true)
    const until = await verifyFundingWindow(props).catch(() => undefined)
    if (attempt !== generation.current) return
    setPending(false)
    if (until) setChecked({ order, until })
    else setFailed(true)
  }

  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (
      !checked ||
      checked.order !== order ||
      Date.now() >= checked.until ||
      !event.currentTarget.isConnected
    ) {
      event.preventDefault()
    }
    setChecked(undefined)
  }

  return (
    <details className="mt-4 text-left text-sm">
      <summary className="cursor-pointer font-medium">{t('public.invoice.fundingHelp')}</summary>
      <p className="my-2 text-muted-foreground">{t('public.invoice.fundingNotice')}</p>
      {checked?.order === order ? (
        <div className="flex flex-col gap-2">
          {(['swap', 'bridge'] as const).map((market) => (
            <a
              key={market}
              href={markets[market]}
              target="_blank"
              rel="noopener noreferrer"
              onClick={open}
              onAuxClick={open}
              className="underline underline-offset-2"
            >
              {t(market === 'swap' ? 'public.invoice.fundingSwap' : 'public.invoice.fundingBridge')}
            </a>
          ))}
        </div>
      ) : (
        <button
          type="button"
          className="rounded-lg border px-3 py-2"
          onClick={check}
          disabled={pending}
        >
          {t('public.invoice.fundingCheck')}
        </button>
      )}
      {failed && <p role="alert">{t('public.invoice.fundingFailed')}</p>}
    </details>
  )
}
