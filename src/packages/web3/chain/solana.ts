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
  CreateSolanaTransaction,
  QRCodeText,
  SendTransaction,
  SolanaNetworkInfo,
  SolanaTransactionDetail,
  TransactionDetail,
  TransactionRequest,
  TRANSACTIONSTATUS,
} from '../types'
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from '@solana/web3.js'
import { ethers } from 'ethers'
import { RPC } from '../rpc'
import {
  FindDecimalsByChainIdsAndContractAddress,
  FindTokenByChainIdsAndContractAddress,
} from '@/utils/web3'
import {
  AccountLayout,
  createTransferInstruction,
  getOrCreateAssociatedTokenAccount,
  TOKEN_PROGRAM_ID,
} from '@solana/spl-token'
import { GetBlockchainTxUrl } from '@/utils/chain/solana'
import { BigDiv, BigMul } from '@/utils/number'
import { BLOCKSCAN } from '../block_scan'
import bs58 from 'bs58'

export class SOLANA {
  static chain = CHAINS.SOLANA

  static getChainIds(isMainnet: boolean): CHAINIDS {
    return isMainnet ? CHAINIDS.SOLANA : CHAINIDS.SOLANA_DEVNET
  }

  static getChainName(isMainnet: boolean): INNERCHAINNAMES {
    return isMainnet ? INNERCHAINNAMES.SOLANA : INNERCHAINNAMES.SOLANA_DEVNET
  }

  /** Typical base fee (~5000 lamports) when RPC is unavailable. */
  static readonly DEFAULT_FEE_SOL = 0.000005

  private static preferredRpcByNetwork: Partial<Record<'mainnet' | 'devnet', string>> = {}

  static async getConnection(isMainnet: boolean): Promise<Connection> {
    const networkKey = isMainnet ? 'mainnet' : 'devnet'
    const urls = RPC.getRpcsByChainIds(this.getChainIds(isMainnet))
    const preferred = this.preferredRpcByNetwork[networkKey]
    const ordered = preferred
      ? [preferred, ...urls.filter((u) => u !== preferred)]
      : urls

    let lastError: unknown

    for (const url of ordered) {
      try {
        const connection = new Connection(url, {
          commitment: 'confirmed',
          confirmTransactionInitialTimeout: 60_000,
          // Fail fast so we can rotate to the next RPC (default undici timeout is too long).
          fetch: (input, init) => {
            const signal =
              typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
                ? AbortSignal.timeout(8_000)
                : init?.signal
            return fetch(input, { ...init, signal: signal ?? init?.signal })
          },
        })
        // Probe — fail fast on 429 / dead endpoints before callers do heavier work
        await connection.getSlot('processed')
        this.preferredRpcByNetwork[networkKey] = url
        return connection
      } catch (e) {
        lastError = e
        if (this.preferredRpcByNetwork[networkKey] === url) {
          delete this.preferredRpcByNetwork[networkKey]
        }
        console.warn(`[SOLANA] RPC unavailable (${url}), trying next`, e)
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error('can not connect to any solana rpc')
  }

  static createAccountBySeed(isMainnet: boolean, seed: Buffer): ChainAccountType {
    // const path = `m/44'/501'/0'/0`;

    try {
      const keypair = Keypair.fromSeed(Uint8Array.from(seed).slice(0, 32))
      const privateKey = keypair.secretKey.toString()
      const address = keypair.publicKey.toString()

      return {
        chain: this.chain,
        address: address,
        privateKey: privateKey,
        note: 'SOLANA',
        isMainnet: isMainnet,
      }
    } catch (e) {
      console.error(e)
      throw new Error('can not create a wallet of solana')
    }
  }

  static createAccountByPrivateKey(isMainnet: boolean, privateKey: string): ChainAccountType {
    try {
      const keypair = Keypair.fromSecretKey(Uint8Array.from(Buffer.from(privateKey)))
      const address = keypair.publicKey.toString()

      return {
        chain: this.chain,
        address: address,
        privateKey: privateKey,
        note: 'SOLANA',
        isMainnet: isMainnet,
      }
    } catch (e) {
      console.error(e)
      throw new Error('can not create a wallet of solana')
    }
  }

  static checkAddress(address: string): boolean {
    try {
      const trimmed = String(address ?? '').trim()
      if (!trimmed) return false
      // Any well-formed base58 32-byte key is a valid destination (wallets and PDAs).
      new PublicKey(trimmed)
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
          case INNERCHAINNAMES.SOLANA:
            network = 1
            break
          case INNERCHAINNAMES.SOLANA_DEVNET:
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
          token = COINS.SOL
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
    const items = {} as AssetBalance
    try {
      items.SOL = await this.getSolBalance(isMainnet, address)
    } catch (e) {
      // Soft-fail: public RPC outages must not 500 the wallet page.
      console.warn('[SOLANA] getSolBalance failed, returning 0', e)
      items.SOL = '0'
    }

    const coins = BLOCKCHAINNAMES.find(
      (item) => item.chainId === this.getChainIds(isMainnet)
    )?.coins
    if (coins && coins.length > 0) {
      const tokens = coins.filter((item) => !item.isMainCoin)
      await Promise.all(
        tokens.map(async (token) => {
          if (!token.contractAddress) return
          try {
            items[token.symbol] = await this.getTokenBalance(
              isMainnet,
              address,
              token.contractAddress
            )
          } catch (e) {
            console.warn(`[SOLANA] token balance ${token.symbol} failed, returning 0`, e)
            items[token.symbol] = '0'
          }
        })
      )
    }
    return items
  }

  static async getSolBalance(isMainnet: boolean, address: string): Promise<string> {
    try {
      const connection = await this.getConnection(isMainnet)
      const balance = await connection.getBalance(new PublicKey(address))
      return ethers.formatUnits(balance, 9)
    } catch (e) {
      console.warn('[SOLANA] getSolBalance error', e)
      throw e
    }
  }

  static async getTokenBalance(
    isMainnet: boolean,
    address: string,
    contractAddress: string
  ): Promise<string> {
    try {
      const connection = await this.getConnection(isMainnet)

      const mintAddress = new PublicKey(contractAddress)
      const ownerAddress = new PublicKey(address)

      let response = await connection.getTokenAccountsByOwner(ownerAddress, {
        programId: TOKEN_PROGRAM_ID,
      })

      if (response.value && response.value.length > 0) {
        for (const item of response.value) {
          const accountInfo = AccountLayout.decode(new Uint8Array(item.account.data))

          const amount = accountInfo.amount.toString()

          if (accountInfo.mint.toString() === mintAddress.toString()) {
            const tokenDecimals = await this.getTokenDecimals(isMainnet, contractAddress)

            return ethers.formatUnits(amount, tokenDecimals)
          }
        }
      }

      return '0'
    } catch (e) {
      console.warn('[SOLANA] getTokenBalance error', e)
      throw e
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
      const connection = await this.getConnection(isMainnet)
      const mintInfo = await connection.getParsedAccountInfo(new PublicKey(contractAddress))
      // @ts-ignore
      return mintInfo.value?.data.parsed.info.decimals
    } catch (e) {
      console.error(e)
      throw new Error('can not get the decimals of solana')
    }
  }

  // static async decodeTokenTransfer(isMainnet: boolean, hash: string): Promise<TokenTransactionDetail> {
  //   try {
  //     const connection = await this.getConnection(isMainnet)
  //     const tx = await connection.getParsedTransaction(hash, {
  //       commitment: 'confirmed'
  //     })

  //     if (tx) {
  //       tx.transaction.message.instructions.forEach(async (insturction) => {

  //       })
  //     }

  //   } catch (e) {
  //     console.error(e);
  //     throw new Error('can not decode token transfer of solana');
  //   }
  // }

  static async getTokenTransferToAmountAndTokenByInput(
    isMainnet: boolean,
    input: string
  ): Promise<any> {}

  static async getTransactionStatus(isMainnet: boolean, hash: string): Promise<TRANSACTIONSTATUS> {
    try {
      const connection = await this.getConnection(isMainnet)
      const tx = await connection.getParsedTransaction(hash, {
        commitment: 'confirmed',
        maxSupportedTransactionVersion: 0,
      })

      if (tx && !tx.meta?.err) {
        return TRANSACTIONSTATUS.SUCCESS
      } else {
        return TRANSACTIONSTATUS.FAILED
      }
    } catch (e) {
      console.error(e)
      throw new Error('can not get tx status of solana')
    }
  }

  // static async getTransactionResult(isMainnet: boolean, hash: string): Promise<any> {}

  static async getTransactions(
    isMainnet: boolean,
    address: string,
    _limit: number = 10
  ): Promise<SolanaTransactionDetail[]> {
    try {
      if (!BLOCKSCAN.isConfigured) {
        return []
      }
      const url = `${BLOCKSCAN.baseUrl}/node/solana/getTransactions?chain_id=${this.getChainIds(
        isMainnet
      )}&address=${encodeURIComponent(address)}`
      const response = await BLOCKSCAN.axiosInstance.get(url)
      if (response.data.code !== 10200 || !Array.isArray(response.data.data)) {
        return []
      }

      return response.data.data.map((tx: any) => {
        const amount = String(tx.amount ?? tx.value ?? '')
        const typeRaw = String(tx.type || 'None')
        const type: SolanaTransactionDetail['type'] =
          typeRaw.toLowerCase().includes('send')
            ? 'Send'
            : typeRaw.toLowerCase().includes('receiv')
              ? 'Received'
              : 'None'
        return {
          chainId: Number(tx.chainId ?? this.getChainIds(isMainnet)),
          address: String(tx.address || address),
          hash: String(tx.hash || ''),
          asset: String(tx.asset || 'SOL'),
          contractAddress: String(tx.contractAddress || ''),
          type,
          status: tx.status === 'Failed' ? TRANSACTIONSTATUS.FAILED : TRANSACTIONSTATUS.SUCCESS,
          blockTimestamp: Number(tx.blockTimestamp || 0),
          value: amount,
          from: '',
          to: '',
        } satisfies SolanaTransactionDetail
      })
    } catch (e) {
      console.error(e)
      return []
    }
  }

  static async getTransactionDetail(isMainnet: boolean, hash: string): Promise<TransactionDetail> {
    try {
      const connection = await this.getConnection(isMainnet)

      const tx: any = await connection.getParsedTransaction(hash, {
        commitment: 'confirmed',
        maxSupportedTransactionVersion: 0,
      })

      if (tx) {
        let from,
          to,
          value,
          asset = ''

        for (const instruction of tx.transaction.message.instructions) {
          if (instruction.programId.equals(PublicKey.default)) {
            const parsed = instruction.parsed

            if (parsed.type && parsed.type === 'transfer') {
              from = new PublicKey(parsed.info.source).toBase58()
              to = new PublicKey(parsed.info.destinatio).toBase58()
              value = (parsed.info.lamports / 1_000_000_000).toString()
              asset = 'SOL'
            }

            break
          } else if (instruction.programId.equals(TOKEN_PROGRAM_ID)) {
            const parsed = instruction.parsed

            if (parsed.type && parsed.type === 'transferChecked') {
              const mint = parsed.info.mint

              from = new PublicKey(parsed.info.source).toBase58()
              to = new PublicKey(parsed.info.destination).toBase58()
              value = ethers.formatUnits(
                parsed.info.tokenAmount.amount,
                parsed.info.tokenAmount.decimals
              )
              const token = FindTokenByChainIdsAndContractAddress(this.getChainIds(isMainnet), mint)
              asset = token.symbol
            }

            break
          }
        }

        return {
          hash: tx.signatures[0],
          from: from,
          to: to,
          value: value,
          asset: asset,
          fee: tx.meta?.fee,
          status: tx.meta?.err ? TRANSACTIONSTATUS.FAILED : TRANSACTIONSTATUS.SUCCESS,
          slot: tx.slot,
          url: GetBlockchainTxUrl(isMainnet, hash),
        }
      }

      throw new Error('can not get the transaction of solana')
    } catch (e) {
      console.error(e)
      throw new Error('can not get the transaction of solana')
    }
  }

  static async getNetworkInfo(isMainnet: boolean): Promise<SolanaNetworkInfo> {
    const defaults: SolanaNetworkInfo = {
      feePerSignatureSol: this.DEFAULT_FEE_SOL,
      feePerSignatureLamports: Math.round(this.DEFAULT_FEE_SOL * LAMPORTS_PER_SOL),
      slot: 0,
      blockHeight: 0,
      epoch: 0,
      slotIndex: 0,
      slotsInEpoch: 0,
      epochProgress: 0,
      rentExemptMinSol: 0.00089088,
      priorityFeeMicroLamports: 0,
    }

    try {
      const connection = await this.getConnection(isMainnet)

      const [epochInfo, blockHeight, rentLamports, feeSol, recentFees] = await Promise.all([
        connection.getEpochInfo('confirmed'),
        connection.getBlockHeight('confirmed').catch(() => 0),
        connection.getMinimumBalanceForRentExemption(0).catch(() => 890_880),
        this.getFeePerSignature(isMainnet),
        connection.getRecentPrioritizationFees().catch(() => [] as { prioritizationFee: number }[]),
      ])

      const sortedFees = (recentFees || [])
        .map((f) => Number(f?.prioritizationFee) || 0)
        .filter((n) => n > 0)
        .sort((a, b) => a - b)
      const medianPriority =
        sortedFees.length > 0 ? sortedFees[Math.floor(sortedFees.length / 2)] : 0

      const slotsInEpoch = Number(epochInfo.slotsInEpoch) || 0
      const slotIndex = Number(epochInfo.slotIndex) || 0
      const epochProgress =
        slotsInEpoch > 0 ? Math.min(100, Math.max(0, (slotIndex / slotsInEpoch) * 100)) : 0

      const feePerSignatureSol =
        Number.isFinite(feeSol) && feeSol > 0 ? feeSol : this.DEFAULT_FEE_SOL

      return {
        feePerSignatureSol,
        feePerSignatureLamports: Math.round(feePerSignatureSol * LAMPORTS_PER_SOL),
        slot: Number(epochInfo.absoluteSlot) || 0,
        blockHeight: Number(blockHeight) || 0,
        epoch: Number(epochInfo.epoch) || 0,
        slotIndex,
        slotsInEpoch,
        epochProgress,
        rentExemptMinSol: Number(rentLamports) / LAMPORTS_PER_SOL,
        priorityFeeMicroLamports: medianPriority,
      }
    } catch (e) {
      console.warn('[SOLANA] getNetworkInfo failed, using defaults', e)
      return defaults
    }
  }

  // fee = number * feeCalculator
  static async getFee(isMainnet: boolean, txParams: Transaction): Promise<number> {
    try {
      const lamportsPerSignature = await this.getFeePerSignature(isMainnet)

      if (lamportsPerSignature) {
        const signatureCount = txParams.signatures.length
        return Number(BigMul(String(lamportsPerSignature), String(signatureCount)))
      }

      throw new Error('can not get the fee of solana')
    } catch (e) {
      console.error(e)
      throw new Error('can not get the fee of solana')
    }
  }

  static async getFeePerSignature(
    isMainnet: boolean,
    from?: PublicKey,
    to?: PublicKey
  ): Promise<number> {
    try {
      from = from ? from : Keypair.generate().publicKey
      to = to ? to : Keypair.generate().publicKey

      const connection = await this.getConnection(isMainnet)
      const { blockhash } = await connection.getLatestBlockhash()

      const transaction = new Transaction({
        recentBlockhash: blockhash,
        feePayer: from,
      })

      transaction.add(
        SystemProgram.transfer({
          fromPubkey: from,
          toPubkey: to,
          lamports: LAMPORTS_PER_SOL / 100,
        })
      )

      const priorityFeePerUnit = 100
      transaction.add(
        ComputeBudgetProgram.setComputeUnitPrice({
          microLamports: priorityFeePerUnit,
        })
      )

      const message = transaction.compileMessage()
      const response = await connection.getFeeForMessage(message, 'confirmed')

      if (response && response.value) {
        // Numeric return for legacy getGasPrice/getFee; derive SOL via lamports string division.
        return Number(BigDiv(String(response.value), '1000000000'))
      }

      console.warn('[SOLANA] getFeeForMessage empty, using default fee')
      return this.DEFAULT_FEE_SOL
    } catch (e) {
      // Soft-fail: Alchemy/public RPC quota or outage should not 500 the wallet page
      console.warn('[SOLANA] getFeePerSignature failed, using default fee', e)
      return this.DEFAULT_FEE_SOL
    }
  }

  static async createTransaction(
    isMainnet: boolean,
    request: CreateSolanaTransaction
  ): Promise<Transaction> {
    if (request.contractAddress) {
      return await this.createTokenTransaction(isMainnet, request)
    } else {
      return await this.createSolTransaction(isMainnet, request)
    }
  }

  static async createSolTransaction(
    isMainnet: boolean,
    request: CreateSolanaTransaction
  ): Promise<Transaction> {
    const connection = await this.getConnection(isMainnet)
    const { blockhash } = await connection.getLatestBlockhash()

    if (!request.privateKey || request.privateKey === '') {
      throw new Error('can not get the private key of solana')
    }

    const sender = Keypair.fromSecretKey(new Uint8Array(request.privateKey.split(',').map(Number)))
    if (sender.publicKey.toString() !== request.from) {
      throw new Error('The private key and the address do not match')
    }

    const transaction = new Transaction({
      recentBlockhash: blockhash,
      feePayer: sender.publicKey,
    })

    transaction.add(
      SystemProgram.transfer({
        fromPubkey: sender.publicKey,
        toPubkey: new PublicKey(request.to),
        lamports: ethers.parseUnits(request.value, 9),
      })
    )

    return transaction
  }

  static async createTokenTransaction(
    isMainnet: boolean,
    request: CreateSolanaTransaction
  ): Promise<Transaction> {
    const connection = await this.getConnection(isMainnet)
    const { blockhash } = await connection.getLatestBlockhash()

    if (!request.privateKey || request.privateKey === '') {
      throw new Error('can not get the private key of solana')
    }

    const sender = Keypair.fromSecretKey(new Uint8Array(request.privateKey.split(',').map(Number)))
    if (sender.publicKey.toString() !== request.from) {
      throw new Error('The private key and the address do not match')
    }

    if (!request.contractAddress || request.contractAddress === '') {
      throw new Error('can not get the contract address of solana')
    }

    const mintPubKey = new PublicKey(request.contractAddress)
    const toPubkey = new PublicKey(request.to)
    const token = FindTokenByChainIdsAndContractAddress(
      this.getChainIds(isMainnet),
      request.contractAddress
    )

    const fromTokenAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      sender,
      mintPubKey,
      sender.publicKey
    )

    const toTokenAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      sender,
      mintPubKey,
      toPubkey
    )

    const transaction = new Transaction({
      recentBlockhash: blockhash,
    }).add(
      createTransferInstruction(
        fromTokenAccount.address,
        toTokenAccount.address,
        sender.publicKey,
        ethers.parseUnits(request.value, token.decimals)
      )
    )

    return transaction
  }

  static async sendTransaction(isMainnet: boolean, request: SendTransaction): Promise<string> {
    try {
      if (!request.privateKey || request.privateKey === '') {
        throw new Error('can not get the private key of solana')
      }

      const connection = await this.getConnection(isMainnet)

      const cRequest: CreateSolanaTransaction = {
        from: request.from,
        to: request.to,
        privateKey: request.privateKey,
        value: request.value,
        contractAddress: request.coin.contractAddress,
      }

      const sender = Keypair.fromSecretKey(
        new Uint8Array(request.privateKey.split(',').map(Number))
      )

      const tx = await this.createTransaction(isMainnet, cRequest)

      const signature = await connection.sendTransaction(tx, [sender])
      if (signature) {
        return signature
      }

      throw new Error('can not send the transaction of solana')
    } catch (e) {
      console.error(e)
      throw new Error('can not send the transaction of solana')
    }
  }
}
