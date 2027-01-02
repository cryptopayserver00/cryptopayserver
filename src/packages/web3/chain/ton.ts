import axios from 'axios'
import {
  BLOCKCHAINNAMES,
  CHAINIDS,
  CHAINS,
  COINS,
  INNERCHAINNAMES,
} from '@/packages/constants/blockchain'
import {
  AssetBalance,
  ChainAccountType,
  CreateTonTransaction,
  EthereumTransactionDetail,
  QRCodeText,
  SendTransaction,
  TransactionDetail,
  TRANSACTIONSTATUS,
} from '../types'
import { ethers } from 'ethers'
import {
  FindDecimalsByChainIdsAndContractAddress,
  FindTokenByChainIdsAndContractAddress,
} from '@/utils/web3'
import { GetBlockchainTxUrl } from '@/utils/chain/ton'
import { BLOCKSCAN } from '../block_scan'
import {
  keyPairFromSecretKey,
  keyPairFromSeed,
  mnemonicToPrivateKey,
  mnemonicToWalletKey,
} from '@ton/crypto'
import {
  Address,
  beginCell,
  fromNano,
  internal,
  JettonMaster,
  JettonWallet,
  SendMode,
  toNano,
  TonClient,
  WalletContractV4,
  WalletContractV5R1,
} from '@ton/ton'
import TonWeb from 'tonweb'

export class TON {
  static chain = CHAINS.TON

  static axiosInstance = axios.create({
    timeout: 50000,
  })

  static getChainIds(isMainnet: boolean): CHAINIDS {
    return isMainnet ? CHAINIDS.TON : CHAINIDS.TON_TESTNET
  }

  static getChainName(isMainnet: boolean): INNERCHAINNAMES {
    return isMainnet ? INNERCHAINNAMES.TON : INNERCHAINNAMES.TON_TESTNET
  }

  static getTonClient(isMainnet: boolean): TonClient {
    const url = isMainnet
      ? 'https://toncenter.com/api/v2/jsonRPC'
      : 'https://testnet.toncenter.com/api/v2/jsonRPC'
    return new TonClient({
      endpoint: url,
      apiKey: process.env.TON_API_KEY,
    })
  }

  static getTonWebClient(isMainnet: boolean): TonWeb {
    const url = isMainnet
      ? 'https://toncenter.com/api/v2/jsonRPC'
      : 'https://testnet.toncenter.com/api/v2/jsonRPC'
    return new TonWeb(
      new TonWeb.HttpProvider(url, {
        apiKey: process.env.TON_API_KEY,
      })
    )
  }

  static async createAccountBySeed(
    isMainnet: boolean,
    seed: Buffer,
    mnemonic: string
  ): Promise<ChainAccountType> {
    const path = `m/44'/607'/0'/0/0`

    try {
      const keyPair = await mnemonicToPrivateKey(mnemonic.split(' '))
      const publicKey = keyPair.publicKey

      const wallet = WalletContractV4.create({
        publicKey: publicKey,
        workchain: 0,
      })

      const addressOptions = {
        urlSafe: true,
        bounceable: false,
        testOnly: !isMainnet,
      }

      const address = wallet.address.toString(addressOptions)

      return {
        chain: this.chain,
        address: address,
        privateKey: keyPair.secretKey.toString('hex'),
        note: 'TON',
        isMainnet: isMainnet,
      }
    } catch (e) {
      console.error(e)
      throw new Error('can not create a wallet of ton')
    }
  }

  static async createAccountByPrivateKey(
    isMainnet: boolean,
    privateKey: string
  ): Promise<ChainAccountType> {
    try {
      const keypair = keyPairFromSecretKey(Buffer.from(privateKey))

      const wallet = WalletContractV4.create({
        publicKey: keypair.publicKey,
        workchain: 0,
      })

      const addressOptions = {
        urlSafe: true,
        bounceable: false,
        testOnly: !isMainnet,
      }

      const address = wallet.address.toString(addressOptions)

      return {
        chain: this.chain,
        address: address,
        privateKey: privateKey,
        note: 'TON',
        isMainnet: isMainnet,
      }
    } catch (e) {
      console.error(e)
      throw new Error('can not create a wallet of ton')
    }
  }

  static checkAddress(_isMainnet: boolean, address: string): boolean {
    try {
      const trimmed = String(address ?? '').trim()
      if (!trimmed) return false
      Address.parse(trimmed)
      return true
    } catch {
      return false
    }
  }

  static checkQRCodeText(text: string): boolean {
    const regex = `^(${this.getChainName(true)}|${this.getChainName(
      false
    )}):([^?]+)(\\?token=([^&]+)&amount=((\\d*\\.?\\d+))|\\?amount=((\\d*\\.?\\d+)))$`

    try {
      const matchText = text.match(regex)
      if (matchText) {
        return true
      }
      return false
    } catch (e) {
      console.error(e)
      return false
    }
  }

  static parseQRCodeText(text: string): QRCodeText {
    const regex = `^(${this.getChainName(true)}|${this.getChainName(
      false
    )}):([^?]+)(\\?token=([^&]+)&amount=((\\d*\\.?\\d+))|\\?amount=((\\d*\\.?\\d+)))$`

    try {
      const matchText = text.match(regex)

      let network = 0
      let networkString = ''
      let address = ''
      let token = ''
      let tokenAddress = ''
      let amount = ''

      if (matchText) {
        networkString = matchText[1]
        address = matchText[2]

        switch (networkString) {
          case INNERCHAINNAMES.TON:
            network = 1
            break
          case INNERCHAINNAMES.TON_TESTNET:
            network = 2
            break
          default:
            throw new Error('Invalid QR code text format')
        }

        if (matchText[4]) {
          tokenAddress = matchText[4]
          amount = matchText[6]

          const coin = FindTokenByChainIdsAndContractAddress(
            this.getChainIds(network === 1),
            tokenAddress
          )
          token = coin.name
        } else {
          amount = matchText[7]
          token = COINS.TON
        }
      }

      return {
        network,
        networkString,
        address,
        token,
        tokenAddress,
        amount,
      }
    } catch (e) {
      console.error(e)
      return {} as QRCodeText
    }
  }

  static generateQRCodeText(
    isMainnet: boolean,
    address: string,
    contractAddress?: string,
    amount?: string
  ): string {
    let qrcodeText = `${this.getChainName(isMainnet)}:${address}?`

    amount = amount || '0'

    if (contractAddress) {
      qrcodeText += `token=${contractAddress}&amount=${amount}`
    } else {
      qrcodeText += `amount=${amount}`
    }

    return qrcodeText
  }

  static async getAssetBalance(isMainnet: boolean, address: string): Promise<AssetBalance> {
    try {
      let items = {} as AssetBalance
      items.TON = await this.getTONBalance(isMainnet, address)

      const coins = BLOCKCHAINNAMES.find(
        (item) => item.chainId === this.getChainIds(isMainnet)
      )?.coins
      if (coins && coins.length > 0) {
        const tokens = coins.filter((item) => !item.isMainCoin)

        const promises = tokens.map(async (token) => {
          if (token.contractAddress && token.contractAddress !== '') {
            const balance = await this.getTokenBalance(isMainnet, address, token.contractAddress)
            items[token.symbol] = balance
          }
        })

        await Promise.all(promises)
      }
      return items
    } catch (e) {
      console.error(e)
      throw new Error('can not get the asset balance of ton')
    }
  }

  static async getTONBalance(isMainnet: boolean, address: string): Promise<string> {
    try {
      const client = this.getTonClient(isMainnet)

      const balance = await client.getBalance(Address.parse(address))

      return fromNano(balance)
    } catch (e) {
      console.error(e)
      throw new Error('can not get the ton balance of ton')
    }
  }

  static async getTokenBalance(
    isMainnet: boolean,
    address: string,
    contractAddress: string
  ): Promise<string> {
    try {
      const client = this.getTonClient(isMainnet)
      const owner = Address.parse(address)
      const master = client.open(JettonMaster.create(Address.parse(contractAddress)))
      // Resolve the owner's jetton wallet for this master — never use the master
      // contract's native TON balance (that was returning fake USDT amounts).
      const jettonWalletAddress = await master.getWalletAddress(owner)
      const jettonWallet = client.open(JettonWallet.create(jettonWalletAddress))
      const balance = await jettonWallet.getBalance()
      const tokenDecimals = await this.getTokenDecimals(isMainnet, contractAddress)
      if (!tokenDecimals || tokenDecimals <= 0) {
        return '0'
      }
      return ethers.formatUnits(balance, tokenDecimals)
    } catch (e) {
      console.error(e)
      // Uninitialized jetton wallets / RPC blips should not break the whole asset list.
      return '0'
    }
  }

  static async getTokenDecimals(isMainnet: boolean, contractAddress: string): Promise<number> {
    const decimals = FindDecimalsByChainIdsAndContractAddress(
      this.getChainIds(isMainnet),
      contractAddress
    )
    if (decimals && decimals > 0) {
      return decimals
    }

    try {
      // const tonweb = this.getTonClient(isMainnet);

      return 0
    } catch (e) {
      console.error(e)
      throw new Error('can not get the decimals of ton')
    }
  }

  static async getTransactionDetail(isMainnet: boolean, hash: string): Promise<TransactionDetail> {
    try {
      const tonweb = this.getTonClient(isMainnet)
      const explorerUrl = GetBlockchainTxUrl(isMainnet, hash)

      return {
        blockNumber: 0,
        blockTimestamp: 0,
        hash: hash,
        from: '',
        to: '',
        value: '',
        status: TRANSACTIONSTATUS.SUCCESS,
        fee: '',
        url: explorerUrl,
        asset: '',
      }
    } catch (e) {
      console.error(e)
      throw new Error('can not get the transaction of ton')
    }
  }

  static async getTransactions(
    isMainnet: boolean,
    address: string,
    symbol?: string
  ): Promise<EthereumTransactionDetail[]> {
    try {
      symbol = symbol ? symbol : ''

      const url = `${BLOCKSCAN.baseUrl}/node/ton/getTransactions?chain_id=${this.getChainIds(
        isMainnet
      )}&address=${address}&asset=${symbol}`
      const response = await BLOCKSCAN.axiosInstance.get(url)
      if (response.data.code === 10200 && response.data.data) {
        const txs = response.data.data

        return txs
      } else {
        return []
      }
    } catch (e) {
      console.error(e)
      return []
      // throw new Error('can not get the transactions of ton');
    }
  }

  static async createTransaction(isMainnet: boolean, request: CreateTonTransaction): Promise<any> {
    if (request.contractAddress) {
      return await this.createTokenTransaction(isMainnet, request)
    } else {
      return await this.createTONTransaction(isMainnet, request)
    }
  }

  static async keyPairFromRequest(request: { mnemonic?: string; privateKey?: string }) {
    const mnemonic = String(request.mnemonic || '').trim()
    if (mnemonic && mnemonic !== 'undefined' && mnemonic !== 'null') {
      return mnemonicToPrivateKey(mnemonic.split(' '))
    }
    const raw = String(request.privateKey || '').trim().replace(/^0x/i, '')
    if (/^[0-9a-fA-F]{128}$/.test(raw)) {
      return keyPairFromSecretKey(Buffer.from(raw, 'hex'))
    }
    throw new Error('can not get the mnemonic of ton')
  }

  static jettonTransferBody(params: {
    amount: bigint
    destination: Address
    responseDestination: Address
  }) {
    return beginCell()
      .storeUint(0xf8a7ea5, 32)
      .storeUint(0, 64)
      .storeCoins(params.amount)
      .storeAddress(params.destination)
      .storeAddress(params.responseDestination)
      .storeBit(0)
      .storeCoins(BigInt(1))
      .storeBit(0)
      .endCell()
  }

  static async createTokenTransaction(
    isMainnet: boolean,
    request: CreateTonTransaction
  ): Promise<string> {
    if (!request.contractAddress || request.contractAddress === '') {
      throw new Error('can not get the contract address of ton')
    }

    try {
      const client = this.getTonClient(isMainnet)
      const keyPair = await this.keyPairFromRequest(request)
      const wallet = WalletContractV4.create({
        workchain: 0,
        publicKey: keyPair.publicKey,
      })
      const walletContract = client.open(wallet)
      const decimals = await this.getTokenDecimals(isMainnet, request.contractAddress)
      if (!decimals || decimals <= 0) {
        throw new Error('can not get the decimals of ton')
      }
      const amount = BigInt(ethers.parseUnits(String(request.value), decimals).toString())
      const master = client.open(JettonMaster.create(Address.parse(request.contractAddress)))
      const jettonWalletAddress = await master.getWalletAddress(wallet.address)
      const destination = Address.parse(request.to)
      const seqno = await walletContract.getSeqno()
      const transfer = walletContract.createTransfer({
        seqno,
        secretKey: keyPair.secretKey,
        messages: [
          internal({
            to: jettonWalletAddress,
            value: toNano('0.08'),
            bounce: true,
            body: this.jettonTransferBody({
              amount,
              destination,
              responseDestination: wallet.address,
            }),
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
      throw new Error('can not send the transaction of ton')
    } catch (e) {
      console.error(e)
      throw new Error('can not send the transaction of ton')
    }
  }

  static async createTONTransaction(
    isMainnet: boolean,
    request: CreateTonTransaction
  ): Promise<string> {
    try {
      const client = this.getTonClient(isMainnet)

      const keyPair = await this.keyPairFromRequest(request)

      const wallet = WalletContractV4.create({
        workchain: 0,
        publicKey: keyPair.publicKey,
      })

      const walletContract = client.open(wallet)

      const balance = await walletContract.getBalance()
      if (balance < toNano(request.value) + toNano('0.05')) {
        throw new Error('Insufficient balance for transfer and gas')
      }

      const seqno = await walletContract.getSeqno()

      const transfer = walletContract.createTransfer({
        seqno: seqno,
        secretKey: keyPair.secretKey,
        messages: [
          internal({
            to: request.to,
            value: toNano(request.value),
            body: request.memo,
          }),
        ],
        sendMode: SendMode.PAY_GAS_SEPARATELY + SendMode.IGNORE_ERRORS,
      })

      await walletContract.send(transfer)

      const maxAttempts = 30
      const delayMs = 1000

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        setTimeout(() => {}, delayMs)

        const newSeqno = await walletContract.getSeqno()
        if (newSeqno > seqno) {
          const transactions = await client.getTransactions(wallet.address, {
            limit: 1,
          })

          if (transactions.length > 0) {
            const tx = transactions[0]
            return tx.hash().toString('hex')
          }
        }
      }

      throw new Error('can not send the transaction of ton')
    } catch (e) {
      console.error(e)
      throw new Error('can not send the transaction of ton')
    }
  }

  static async sendTransaction(isMainnet: boolean, request: SendTransaction): Promise<string> {
    const cRequest: CreateTonTransaction = {
      mnemonic: request.mnemonic ? String(request.mnemonic) : '',
      privateKey: request.privateKey,
      from: request.from,
      to: request.to,
      value: request.value,
      contractAddress: request.coin.contractAddress,
      memo: String(request.memo),
    }

    const tx = await this.createTransaction(isMainnet, cRequest)
    if (tx) {
      return tx
    }
    throw new Error('can not send the transaction of ton')
  }

  /**
   * Display / find_fee_rate fee in TON.
   * Jetton transfers need more gas than plain TON transfers.
   */
  static async getFeeRate(_isMainnet: boolean): Promise<number> {
    return 0.0055
  }

  static async estimateGasFee(isMainnet: boolean, request: SendTransaction): Promise<string> {
    const isJetton = Boolean(request.coin?.contractAddress)
    const fallback = isJetton ? '0.05' : '0.0055'

    try {
      if (!request.mnemonic && !request.privateKey) {
        return fallback
      }

      const client = this.getTonClient(isMainnet)
      let keyPair
      if (request.mnemonic) {
        keyPair = await mnemonicToPrivateKey(String(request.mnemonic).split(' '))
      } else if (request.privateKey) {
        const raw = String(request.privateKey).trim()
        // Prefer mnemonic path; secret-key hex is 128 hex chars (64-byte ed25519 secret).
        if (/^[0-9a-fA-F]{128}$/.test(raw)) {
          keyPair = keyPairFromSecretKey(Buffer.from(raw, 'hex'))
        } else {
          return fallback
        }
      } else {
        return fallback
      }

      const wallet = WalletContractV4.create({
        workchain: 0,
        publicKey: keyPair.publicKey,
      })
      const walletContract = client.open(wallet)
      const seqno = await walletContract.getSeqno()
      const transfer = walletContract.createTransfer({
        seqno,
        secretKey: keyPair.secretKey,
        messages: [
          internal({
            to: request.to,
            value: toNano(isJetton ? '0.05' : request.value || '0.01'),
            body: request.memo ? String(request.memo) : undefined,
            bounce: true,
          }),
        ],
        sendMode: SendMode.PAY_GAS_SEPARATELY + SendMode.IGNORE_ERRORS,
      })

      // estimateExternalMessageFee is not uniformly available; use init+body size heuristic via tonweb.
      const tonweb = this.getTonWebClient(isMainnet)
      const tonwebWallet = tonweb.wallet.create({ publicKey: keyPair.publicKey })
      const fee = await tonwebWallet.methods
        .transfer({
          secretKey: keyPair.secretKey,
          toAddress: request.to,
          amount: TonWeb.utils.toNano(isJetton ? '0.05' : String(request.value || '0.01')),
          seqno: seqno || 0,
          payload: request.memo ? String(request.memo) : '',
          sendMode: 3,
        })
        .estimateFee()

      const source = fee?.source_fees
      if (source) {
        const total =
          Number(source.in_fwd_fee || 0) +
          Number(source.storage_fee || 0) +
          Number(source.gas_fee || 0) +
          Number(source.fwd_fee || 0)
        if (total > 0) {
          // Add small buffer; jetton needs attached TON for gas.
          const nano = BigInt(total) + (isJetton ? BigInt('40000000') : BigInt('1000000'))
          return fromNano(nano)
        }
      }

      void transfer
      return fallback
    } catch (e) {
      console.warn('[TON] estimateGasFee failed, using fallback', e)
      return fallback
    }
  }
}
