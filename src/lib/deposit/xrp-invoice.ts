import { createHash } from 'crypto'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { XRP } from '@/packages/web3/chain/xrp'
import { buildDepositSalt } from '@/lib/create2/address'
import { loadStoreChainWallet } from '@/lib/deposit/store-chain-wallet'
import { resolveInvoiceTreasuryAddress } from '@/lib/deposit/treasury'
import { withCreate2ForChain, getOrCreateEscrowSettings } from '@/lib/escrow/settings'

export function xrpDestinationTag(storeId: number, orderId: number): number {
  const hash = createHash('sha256')
    .update(buildDepositSalt(storeId, orderId).replace(/^0x/i, ''), 'hex')
    .digest()
  const tag = hash.readUInt32BE(0) % 0xfffffffe
  return tag === 0 ? 1 : tag
}

export async function resolveXrpInvoiceDeposit(params: {
  userId: number
  storeId: number
  orderId: number
  network: number
}): Promise<
  | { ok: true; address: string; destinationTag: number; salt: string }
  | { ok: false; message: string }
> {
  const loaded = await loadStoreChainWallet({
    ...params,
    chainId: CHAINS.XRP,
  })
  if (!loaded.ok) return loaded
  const settings = await getOrCreateEscrowSettings(params.storeId, params.userId)
  const scoped = withCreate2ForChain(settings, CHAINS.XRP, params.network === 1 ? 1 : 2)
  let address = loaded.wallet.address
  try {
    address = await resolveInvoiceTreasuryAddress({
      userId: params.userId,
      storeId: params.storeId,
      chainId: CHAINS.XRP,
      network: params.network,
      configuredTreasury: scoped.create2_treasury_address,
    })
  } catch {
    address = loaded.wallet.address
  }
  return {
    ok: true,
    address,
    destinationTag: xrpDestinationTag(params.storeId, params.orderId),
    salt: buildDepositSalt(params.storeId, params.orderId),
  }
}

export async function findXrpPaymentByDestinationTag(params: {
  network: number
  address: string
  destinationTag: number
  cryptoAmount: number
  createdAt: Date
}): Promise<{ hash: string; fromAddress: string; timestamp: number } | null> {
  const client = XRP.getXrpClient(params.network === 1)
  try {
    await client.connect()
    const response = await client.request({
      command: 'account_tx',
      account: params.address,
      limit: 50,
      ledger_index_min: -1,
      ledger_index_max: -1,
    })
    const rows = (response.result.transactions || []) as Array<{
      tx?: {
        hash?: string
        Account?: string
        Destination?: string
        DestinationTag?: number
        Amount?: string | { value?: string }
        date?: number
      }
      meta?: { TransactionResult?: string; delivered_amount?: string | { value?: string } }
    }>
    const minMs = params.createdAt.getTime() - 2 * 60 * 1000
    for (const row of rows) {
      const tx = row.tx
      if (!tx || row.meta?.TransactionResult !== 'tesSUCCESS') continue
      if (String(tx.Destination || '') !== params.address) continue
      if (Number(tx.DestinationTag) !== Number(params.destinationTag)) continue
      const date = Number(tx.date || 0)
      const tsMs = date > 0 ? (date + 946684800) * 1000 : 0
      if (tsMs && tsMs < minMs) continue
      const delivered = row.meta?.delivered_amount ?? tx.Amount
      const drops =
        typeof delivered === 'string'
          ? Number(delivered)
          : Number((delivered as { value?: string } | undefined)?.value || 0)
      const amount = drops / 1_000_000
      if (!(amount + 1e-9 >= params.cryptoAmount * 0.99)) continue
      return {
        hash: String(tx.hash || ''),
        fromAddress: String(tx.Account || ''),
        timestamp: tsMs || Date.now(),
      }
    }
    return null
  } catch (e) {
    console.error('[xrp] destination tag lookup failed', e)
    return null
  } finally {
    await client.disconnect()
  }
}
