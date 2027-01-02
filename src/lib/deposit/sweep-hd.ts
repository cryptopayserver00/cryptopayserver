import { TonClient, WalletContractV4, internal, SendMode, toNano } from '@ton/ton'
import { keyPairFromSecretKey } from '@ton/crypto'
import { CHAINS, COINS } from '@/packages/constants/blockchain'
import { WEB3 } from '@/packages/web3'
import { FindTokenByChainIdsAndSymbol } from '@/utils/web3'
import { BTCTYPE } from '@/packages/web3/types'
import { depositSchemeForChain } from '@/lib/escrow/chain-capabilities'
import { loadHdInvoiceSigningAccount } from '@/lib/deposit/hd-invoice'
import { resolveInvoiceTreasuryAddress } from '@/lib/deposit/treasury'
import { loadStorePaymentWallet } from '@/lib/payout/store-payment-wallet'

async function sendTonFromSecret(params: {
  network: number
  secretKeyHex: string
  to: string
  value: string
}): Promise<string> {
  const isMainnet = params.network === 1
  const endpoint = isMainnet
    ? 'https://toncenter.com/api/v2/jsonRPC'
    : 'https://testnet.toncenter.com/api/v2/jsonRPC'
  const client = new TonClient({
    endpoint,
    apiKey: process.env.TON_API_KEY,
  })
  const keyPair = keyPairFromSecretKey(Buffer.from(params.secretKeyHex, 'hex'))
  const wallet = WalletContractV4.create({ workchain: 0, publicKey: keyPair.publicKey })
  const walletContract = client.open(wallet)
  const balance = await walletContract.getBalance()
  const sendNano = toNano(params.value)
  if (balance < sendNano + toNano('0.05')) {
    throw new Error('Insufficient TON balance for transfer and gas')
  }
  const seqno = await walletContract.getSeqno()
  const transfer = walletContract.createTransfer({
    seqno,
    secretKey: keyPair.secretKey,
    messages: [
      internal({
        to: params.to,
        value: sendNano,
      }),
    ],
    sendMode: SendMode.PAY_GAS_SEPARATELY + SendMode.IGNORE_ERRORS,
  })
  await walletContract.send(transfer)
  for (let attempt = 0; attempt < 30; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    const newSeqno = await walletContract.getSeqno()
    if (newSeqno > seqno) {
      const transactions = await client.getTransactions(wallet.address, { limit: 1 })
      if (transactions.length > 0) {
        return transactions[0].hash().toString('hex')
      }
    }
  }
  throw new Error('TON invoice sweep was submitted but not confirmed')
}

async function ensureInvoiceGas(params: {
  userId: number
  storeId: number
  chainId: number
  network: number
  depositAddress: string
  nativeBalance: number
  needed: number
}) {
  if (Number.isFinite(params.nativeBalance) && params.nativeBalance + 1e-12 >= params.needed) {
    return
  }
  const loaded = await loadStorePaymentWallet({
    userId: params.userId,
    storeId: params.storeId,
    chainId: params.chainId,
    network: params.network,
  })
  if (!loaded.ok) throw new Error(loaded.message)
  const native = FindTokenByChainIdsAndSymbol(
    WEB3.getChainIds(params.network === 1, params.chainId),
    (params.chainId === CHAINS.TON ? 'TON' : 'SOL') as COINS
  )
  if (!native) throw new Error('Native gas token not found')
  const topUp = String(params.needed)
  const txId = await WEB3.sendTransaction(params.network === 1, {
    coin: native,
    from: loaded.wallet.address,
    to: params.depositAddress,
    value: topUp,
    privateKey: loaded.wallet.privateKey,
    mnemonic: loaded.wallet.mnemonic,
  })
  if (!txId) throw new Error('Failed to top up invoice gas')
}

export async function sweepHdInvoiceDeposit(params: {
  userId: number
  storeId: number
  orderId: number
  chainId: number
  network: number
  depositAddress: string
  tokenSymbol: string
  treasuryAddress: string
}): Promise<{ txId: string; skippedEmpty: boolean }> {
  if (depositSchemeForChain(params.chainId) !== 'hd') {
    throw new Error('HD sweep is only available for HD deposit chains')
  }

  const signing = await loadHdInvoiceSigningAccount({
    userId: params.userId,
    storeId: params.storeId,
    orderId: params.orderId,
    chainId: params.chainId,
    network: params.network,
    expectedAddress: params.depositAddress,
  })
  if (!signing.ok) throw new Error(signing.message)

  const token = FindTokenByChainIdsAndSymbol(
    WEB3.getChainIds(params.network === 1, params.chainId),
    String(params.tokenSymbol || '').toUpperCase() as COINS
  )
  if (!token) throw new Error(`Token not found for ${params.tokenSymbol}`)

  const balances = await WEB3.getAssetBalance(
    params.network === 1,
    params.chainId as CHAINS,
    params.depositAddress
  )
  const rawBalance = String(balances?.[token.symbol] || '0')
  const balance = Number(rawBalance)
  if (!Number.isFinite(balance) || balance <= 0) {
    return { txId: '', skippedEmpty: true }
  }

  if (!token.isMainCoin && (params.chainId === CHAINS.TON || params.chainId === CHAINS.SOLANA)) {
    await ensureInvoiceGas({
      userId: params.userId,
      storeId: params.storeId,
      chainId: params.chainId,
      network: params.network,
      depositAddress: params.depositAddress,
      nativeBalance: Number(balances?.[params.chainId === CHAINS.TON ? 'TON' : 'SOL'] || 0),
      needed: params.chainId === CHAINS.TON ? 0.08 : 0.003,
    })
  }

  if (params.chainId === CHAINS.TON) {
    if (!token.isMainCoin) {
      const txId = await WEB3.sendTransaction(params.network === 1, {
        coin: token,
        from: params.depositAddress,
        to: params.treasuryAddress,
        value: rawBalance,
        privateKey: signing.account.privateKey,
      })
      if (!txId) throw new Error('TON jetton invoice sweep broadcast failed')
      return { txId, skippedEmpty: false }
    }
    const sendValue = Math.max(0, balance - 0.05)
    if (sendValue <= 0) return { txId: '', skippedEmpty: true }
    const txId = await sendTonFromSecret({
      network: params.network,
      secretKeyHex: signing.account.privateKey,
      to: params.treasuryAddress,
      value: String(sendValue),
    })
    return { txId, skippedEmpty: false }
  }

  let value = rawBalance
  if (token.isMainCoin && (params.chainId === CHAINS.SOLANA || params.chainId === CHAINS.BITCOINCASH)) {
    const reserve = params.chainId === CHAINS.SOLANA ? 0.001 : 0.00001
    const next = Math.max(0, balance - reserve)
    if (next <= 0) return { txId: '', skippedEmpty: true }
    value = String(next)
  }

  const txId = await WEB3.sendTransaction(params.network === 1, {
    coin: token,
    from: params.depositAddress,
    to: params.treasuryAddress,
    value,
    privateKey: signing.account.privateKey,
    btcType: (signing.account.note as BTCTYPE) || BTCTYPE.NATIVESEGWIT,
  })
  if (!txId) throw new Error('HD invoice sweep broadcast failed')
  return { txId, skippedEmpty: false }
}

export async function resolveHdTreasuryAddress(params: {
  userId: number
  storeId: number
  chainId: number
  network: number
  configuredTreasury?: string
}): Promise<string> {
  return resolveInvoiceTreasuryAddress(params)
}
