import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppKitAccount, useAppKitNetwork, useAppKitProvider } from '@reown/appkit/react'
import { formatUnits } from 'ethers'
import { fundingText } from '@/lib/invoice/funding-copy'
import { checkFunding, fundingTarget, readFundingBalance, type FundingProps, type WalletProvider } from '@/lib/invoice/usdc-funding'

type Result = NonNullable<Awaited<ReturnType<typeof checkFunding>>>
type Target = NonNullable<ReturnType<typeof fundingTarget>>

function CheckedFunding(props: FundingProps & { target: Target; owner: string; provider: WalletProvider }) {
  const { i18n } = useTranslation()
  const { order, target, owner, provider } = props
  const [checked, setChecked] = useState<{ order: FundingProps['order']; provider: WalletProvider; result: Result }>()
  const [lastOrder, setLastOrder] = useState(order)
  const [lastProvider, setLastProvider] = useState(provider)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const generation = useRef(0)

  useEffect(() => {
    generation.current++
    const clear = () => {
      generation.current++
      setChecked(undefined)
      setPending(false)
      setFailed(false)
    }
    const timer = checked && setTimeout(clear, Math.max(0, checked.result.until - Date.now()))
    document.addEventListener('visibilitychange', clear)
    window.addEventListener('focus', clear)
    return () => {
      generation.current++
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', clear)
      window.removeEventListener('focus', clear)
    }
  }, [checked, order, provider])

  // A poll supersedes both the previous lookup and its result.
  if (lastOrder !== order || lastProvider !== provider) {
    setLastOrder(order)
    setLastProvider(provider)
    setChecked(undefined)
    setPending(false)
    setFailed(false)
  }

  async function check() {
    const attempt = ++generation.current
    setFailed(false)
    setPending(true)
    const result = await checkFunding(props, (current) =>
      readFundingBalance(provider, owner, current)
    ).catch(() => undefined)
    if (attempt !== generation.current) return
    setPending(false)
    if (result) setChecked({ order, provider, result })
    else setFailed(true)
  }

  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (
      !checked ||
      checked.order !== order ||
      checked.provider !== provider ||
      Date.now() >= checked.result.until ||
      !event.currentTarget.isConnected
    ) {
      event.preventDefault()
    }
    setChecked(undefined)
  }

  const result = checked?.order === order && checked.provider === provider && Date.now() < checked.result.until ? checked.result : undefined
  const labels = { network: target.network, native: target.native, source: target.source }
  const language = i18n.resolvedLanguage ?? i18n.language
  return (
    <details className="mt-4 text-left text-sm">
      <summary className="cursor-pointer font-medium">{fundingText(language, 'Help', labels)}</summary>
      <p className="my-2 text-muted-foreground">{fundingText(language, 'Notice', labels)}</p>
      {result ? (
        result.funded ? (
          <p role="status">{fundingText(language, 'Sufficient', labels)}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <p role="status">{fundingText(language, 'Shortfall', {
              ...labels, amount: formatUnits(result.shortfall, 6),
            })}</p>
            {([
              { kind: 'swap', href: result.swap, source: labels.source },
              { kind: 'bridge', href: result.bridge, source: labels.source },
              { kind: 'bnb', href: result.bnbBridge, source: 'BNB Smart Chain (Binance-Peg USDC)' },
              { kind: 'solana', href: result.solanaBridge, source: 'Solana' },
            ] as const)
              .filter(({ href }) => href)
              .map(({ kind, href, source }) => (
                <a
                  key={kind}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                  onClick={open}
                  onAuxClick={open}
                  className="underline underline-offset-2"
                >
                  {fundingText(language, kind === 'swap' ? 'Swap' : 'Bridge', { ...labels, source })}
                </a>
              ))}
          </div>
        )
      ) : (
        <button
          type="button"
          className="rounded-lg border px-3 py-2"
          onClick={check}
          disabled={pending}
        >
          {fundingText(language, 'Check', labels)}
        </button>
      )}
      {failed && <p role="alert">{fundingText(language, 'Failed', labels)}</p>}
    </details>
  )
}

export function UsdcFundingHelp(props: FundingProps) {
  const { address, isConnected } = useAppKitAccount({ namespace: 'eip155' })
  const { walletProvider } = useAppKitProvider<WalletProvider>('eip155')
  const { chainId } = useAppKitNetwork()
  const target = fundingTarget(props.order, props.contract)
  if (
    !target ||
    !isConnected ||
    !walletProvider ||
    typeof walletProvider.request !== 'function' ||
    String(chainId) !== String(target.chainId) ||
    !address ||
    !/^0x[0-9a-fA-F]{40}$/.test(address)
  ) return null

  // Changing wallet or network must discard the previous balance result.
  return <CheckedFunding key={`${target.chainId}:${address.toLowerCase()}`} {...props} target={target} owner={address} provider={walletProvider} />
}
