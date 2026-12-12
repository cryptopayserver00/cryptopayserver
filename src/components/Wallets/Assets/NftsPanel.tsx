import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExternalLink, ImageIcon, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import axios from '@/utils/http/axios'
import { Http } from '@/utils/http/http'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { GetBlockchainAddressUrlByChainIds } from '@/utils/web3'
import { CHAINS } from '@/packages/constants/blockchain'
import { useSnackPresistStore } from '@/lib/store'
import { useShallow } from 'zustand/react/shallow'

type NftItem = {
  contractAddress: string
  tokenId: string
  name: string
  collectionName: string
  description?: string
  imageUrl?: string
  standard: string
  source: string
}

type Props = {
  walletId: number
  storeId: number
  chainId: number
  network: string
  chainName: string
}

export default function NftsPanel({ walletId, storeId, chainId, network, chainName }: Props) {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<NftItem[]>([])
  const [supported, setSupported] = useState(true)
  const [note, setNote] = useState<string>()
  const [indexer, setIndexer] = useState<string>('none')
  const [address, setAddress] = useState<string>()

  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((s) => ({
      setSnackSeverity: s.setSnackSeverity,
      setSnackMessage: s.setSnackMessage,
      setSnackOpen: s.setSnackOpen,
    }))
  )

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const response: any = await axios.get(Http.find_wallet_nfts, {
        params: {
          wallet_id: walletId,
          store_id: storeId,
          chain_id: chainId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })
      if (response.result && response.data) {
        setItems(response.data.items || [])
        setSupported(Boolean(response.data.supported))
        setNote(response.data.note || undefined)
        setIndexer(response.data.indexer || 'none')
        setAddress(response.data.address)
      } else {
        setItems([])
        setSnackSeverity('error')
        setSnackMessage(response.message || t('wallets.assets.nfts.loadFailed'))
        setSnackOpen(true)
      }
    } catch (e) {
      setItems([])
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setLoading(false)
    }
  }, [walletId, storeId, chainId, network, setSnackSeverity, setSnackMessage, setSnackOpen, t])

  const indexerSuffix =
    indexer && indexer !== 'none' ? t('wallets.assets.nfts.viaIndexer', { indexer }) : ''

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t('wallets.assets.nfts.title')}</h2>
          <p className="text-sm text-muted-foreground">
            {t('wallets.assets.nfts.subtitle', { chainName, indexerSuffix })}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()} className="gap-1.5">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('common.refresh')}
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-10 justify-center">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t('wallets.assets.nfts.scanning')}
        </div>
      ) : !supported ? (
        <EmptyState title={t('wallets.assets.nfts.notSupported')} description={note || ''} />
      ) : items.length === 0 ? (
        <EmptyState
          title={t('wallets.assets.nfts.emptyTitle')}
          description={note || t('wallets.assets.nfts.emptyDesc')}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((nft) => (
            <Card key={`${nft.contractAddress}-${nft.tokenId}`} className="overflow-hidden">
              <div className="relative aspect-square bg-muted">
                {nft.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={nft.imageUrl}
                    alt={nft.name}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                    <ImageIcon className="h-10 w-10" />
                  </div>
                )}
              </div>
              <CardContent className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{nft.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{nft.collectionName}</p>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {nft.standard}
                  </Badge>
                </div>
                <p className="font-mono text-xs text-muted-foreground">#{nft.tokenId}</p>
                {address ? (
                  <Button variant="ghost" size="sm" className="h-8 px-0 gap-1" asChild>
                    <a
                      href={GetBlockchainAddressUrlByChainIds(
                        network === 'mainnet',
                        chainId as CHAINS,
                        nft.contractAddress
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t('wallets.assets.nfts.contract')}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {note && items.length > 0 ? (
        <p className="text-xs text-muted-foreground">{note}</p>
      ) : null}
    </div>
  )
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-16 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted">
        <ImageIcon className="h-5 w-5 text-muted-foreground" />
      </div>
      <p className="font-medium">{title}</p>
      {description ? <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p> : null}
    </div>
  )
}
