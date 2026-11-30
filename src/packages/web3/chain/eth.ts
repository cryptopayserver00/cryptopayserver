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
  CreateEthereumTransaction,
  ERC20TransactionDetail,
  EthereumTransactionDetail,
  ETHGasPrice,
  ETHMaxPriorityFeePerGas,
  QRCodeText,
  SendTransaction,
  TransactionDetail,
  TRANSACTIONFUNCS,
  TransactionRequest,
  TRANSACTIONSTATUS,
} from '../types'
import { HDKey } from 'ethereum-cryptography/hdkey.js'
import { ethers, Wallet, Contract } from 'ethers'
import { RPC } from '../rpc'
import { ERC20Abi } from '../abi/erc20'
import {
  FindDecimalsByChainIdsAndContractAddress,
  FindTokenByChainIdsAndContractAddress,
} from '@/utils/web3'
import { BigMul } from '@/utils/number'
import Big from 'big.js'
import { GetBlockchainTxUrl } from '@/utils/chain/eth'
import { BLOCKSCAN } from '../block_scan'
import { decodeErc20Transfer, normalizeEvmTxHash } from './evm_erc20_transfer'
import {
  bufferEvmGas,
  encodeErc20Transfer,
  estimateEvmGas,
  EVM_TOKEN_GAS_FLOOR,
  resolveEvmGasLimit,
} from './evm_gas'

export class ETH {
  static chain = CHAINS.ETHEREUM

  static axiosInstance = axios.create({
    timeout: 50000,
  })

  private static providerCache = new Map<boolean, ethers.JsonRpcProvider>()

  static getChainIds(isMainnet: boolean): CHAINIDS {
    return isMainnet ? CHAINIDS.ETHEREUM : CHAINIDS.ETHEREUM_SEPOLIA
  }

  static getChainName(isMainnet: boolean): INNERCHAINNAMES {
    return isMainnet ? INNERCHAINNAMES.ETHEREUM : INNERCHAINNAMES.ETHEREUM_SEPOLIA
  }

  static async getProvider(isMainnet: boolean): Promise<ethers.JsonRpcProvider> {
    const cached = this.providerCache.get(isMainnet)
    if (cached) {
      return cached
    }

    const provider = new ethers.JsonRpcProvider(
      RPC.getRpcByChainIds(this.getChainIds(isMainnet)),
      this.getChainIds(isMainnet),
      {
        staticNetwork: true,
      }
    )

    try {
      await provider._detectNetwork()
    } catch (err) {
      console.error(err)
      return Promise.reject(err)
    }

    this.providerCache.set(isMainnet, provider)
    return provider
  }

  static createAccountBySeed(isMainnet: boolean, seed: Buffer): ChainAccountType {
    const path = `m/44'/60'/0'/0/0`

    try {
      const hdkey = HDKey.fromMasterSeed(Uint8Array.from(seed)).derive(path)

      const privateKey = Buffer.from(hdkey.privateKey as Uint8Array).toString('hex')
      const wallet = new Wallet(privateKey)
      const address = wallet.address

      return {
        chain: this.chain,
        address: address,
        privateKey: privateKey,
        note: 'ETHEREUM',
        isMainnet: isMainnet,
      }
    } catch (e) {
      console.error(e)
      throw new Error('can not create a wallet of eth')
    }
  }

  static createAccountByPrivateKey(isMainnet: boolean, privateKey: string): ChainAccountType {
    try {
      const wallet = new Wallet(privateKey)
      const address = wallet.address

      return {
        chain: this.chain,
        address: address,
        privateKey: privateKey,
        note: 'ETHEREUM',
        isMainnet: isMainnet,
      }
    } catch (e) {
      console.error(e)
      throw new Error('can not create a wallet of eth')
    }
  }

  static checkAddress(address: string): boolean {
    try {
      const trimmed = String(address ?? '').trim()
      if (!trimmed) return false
      return ethers.isAddress(trimmed)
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
          case INNERCHAINNAMES.ETHEREUM:
            network = 1
            break
          case INNERCHAINNAMES.ETHEREUM_SEPOLIA:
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
          token = COINS.ETH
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
      items.ETH = await this.getETHBalance(isMainnet, address)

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
      throw new Error('can not get the asset balance of eth')
    }
  }

  static async getETHBalance(isMainnet: boolean, address: string): Promise<string> {
    try {
      const provider = await this.getProvider(isMainnet)
      const balance = await provider.getBalance(address)
      return ethers.formatUnits(balance, 18)
    } catch (e) {
      console.error(e)
      throw new Error('can not get the eth balance of eth')
    }
  }

  static async getTokenBalance(
    isMainnet: boolean,
    address: string,
    contractAddress: string
  ): Promise<string> {
    try {
      const provider = await this.getProvider(isMainnet)
      const contract = new Contract(contractAddress, ERC20Abi, provider)
      const result = await contract.balanceOf(address)
      const tokenDecimals = await this.getTokenDecimals(isMainnet, contractAddress)

      return ethers.formatUnits(result, tokenDecimals)
    } catch (e) {
      console.error(e)
      throw new Error('can not get the token balance of eth')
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
      const provider = await this.getProvider(isMainnet)
      const contract = new Contract(contractAddress, ERC20Abi, provider)
      const decimals = await contract.decimals()
      return decimals
    } catch (e) {
      console.error(e)
      throw new Error('can not get the decimals of eth')
    }
  }

  // static async decodeTokenTransfer(isMainnet: boolean, hash: string): Promise<ERC20TransactionDetail> {
  //   try {
  //     const params = [hash];
  //     const response = await RPC.callRPC(this.getChainIds(isMainnet), TRANSACTIONFUNCS.GETTXBYHASH, params);
  //     if (!response || response === null) {
  //       throw new Error('can not get tx by hash');
  //     }

  //     const input = response.result.input;
  //     const { to, amount, token } = await this.getTokenTransferToAmountAndTokenByInput(isMainnet, input);

  //     return {
  //       from: response.result.from,
  //       to: to,
  //       hash: response.result.hash,
  //       asset: token.symbol,
  //       value: amount,
  //     };
  //   } catch (e) {
  //     console.error(e);
  //     throw new Error('can not decode token transfer of eth');
  //   }
  // }

  static async getTokenTransferToAmountAndTokenByInput(
    isMainnet: boolean,
    input: string,
    contractAddress?: string
  ): Promise<{ to: string; amount: string; token: ReturnType<typeof FindTokenByChainIdsAndContractAddress> }> {
    // Caller must pass the token contract (tx.to). Input arg0 is the recipient, not the contract.
    const contract = String(contractAddress || '').trim()
    if (!contract) {
      throw new Error('token contract address required')
    }
    const token = FindTokenByChainIdsAndContractAddress(this.getChainIds(isMainnet), contract)
    if (!token || !Number.isFinite(Number(token.decimals))) {
      throw new Error('unknown token contract')
    }
    const decoded = decodeErc20Transfer(input, Number(token.decimals))
    return {
      to: decoded.to,
      amount: decoded.amount,
      token,
    }
  }

  static async getTransactionStatus(isMainnet: boolean, hash: string): Promise<TRANSACTIONSTATUS> {
    try {
      const params = [hash]
      const response = await RPC.callRPC(
        this.getChainIds(isMainnet),
        TRANSACTIONFUNCS.GETTXRECEIPT,
        params
      )
      if (!response || response === null) {
        throw new Error('can not get tx by hash')
      }

      const status = parseInt(response.result.status, 16)
      if (status === 1) {
        return TRANSACTIONSTATUS.SUCCESS
      } else if (status === 0) {
        return TRANSACTIONSTATUS.FAILED
      }

      throw new Error('can not get tx status of eth')
    } catch (e) {
      console.error(e)
      throw new Error('can not get tx status of eth')
    }
  }

  // static async getTransactionResult(isMainnet: boolean, hash: string): Promise<any> {
  //   try {
  //     const params = [hash];
  //     const response = await RPC.callRPC(this.getChainIds(isMainnet), TRANSACTIONFUNCS.GETTXRECEIPT, params);
  //     if (!response || response === null) {
  //       throw new Error('can not get tx by hash');
  //     }

  //     return response.result;
  //   } catch (e) {
  //     console.error(e);
  //     throw new Error('can not get tx result of eth');
  //   }
  // }

  static async getTransactions(
    isMainnet: boolean,
    address: string,
    symbol?: string
  ): Promise<EthereumTransactionDetail[]> {
    try {
      symbol = symbol ? symbol : ''

      const url = `${BLOCKSCAN.baseUrl}/node/eth/getTransactions?chain_id=${this.getChainIds(
        isMainnet
      )}&address=${address}&asset=${symbol}`
      const response = await BLOCKSCAN.axiosInstance.get(url)

      if (response.data.code === 10200 && response.data.data) {
        let txs = response.data.data

        return txs
      } else {
        return []
      }
    } catch (e) {
      console.error(e)
      return []
      // throw new Error('can not get the transactions of eth');
    }
  }

  static async getTransactionDetail(
    isMainnet: boolean,
    hash: string,
    isPending: boolean = false
  ): Promise<TransactionDetail> {
    const explorerUrl = GetBlockchainTxUrl(isMainnet, hash)

    try {
      if (isPending) {
      } else {
        const normalizedHash = normalizeEvmTxHash(hash)
        const params = [normalizedHash]
        const tx_response = await RPC.callRPC(
          this.getChainIds(isMainnet),
          TRANSACTIONFUNCS.GETTXBYHASH,
          params
        )
        // eth_getTransactionByHash returns { result: null } when unknown on this RPC/network.
        const tx = tx_response?.result
        if (!tx || typeof tx !== 'object') {
          throw new Error('can not get tx by hash')
        }

        let amount: any
        let to: string
        let asset: COINS
        const contractAddress = String(tx.to || '')
        const token = FindTokenByChainIdsAndContractAddress(
          this.getChainIds(isMainnet),
          contractAddress
        )
        if (token) {
          const decoded = await this.getTokenTransferToAmountAndTokenByInput(
            isMainnet,
            tx.input,
            contractAddress
          )
          amount = decoded.amount
          to = decoded.to
          asset = token.symbol
        } else {
          amount = ethers.formatUnits(tx.value ?? '0x0', 18)
          to = contractAddress
          asset = COINS.ETH
        }

        const receipt_response = await RPC.callRPC(
          this.getChainIds(isMainnet),
          TRANSACTIONFUNCS.GETTXRECEIPT,
          params
        )
        const receipt = receipt_response?.result
        if (!receipt || typeof receipt !== 'object') {
          // Tx seen but not mined yet — treat as pending detail rather than hard fail shape.
          return {
            hash: String(tx.hash || normalizedHash),
            from: String(tx.from || ''),
            to: to,
            value: amount,
            asset: asset,
            fee: '0',
            status: TRANSACTIONSTATUS.PENDING,
            blockNumber: 0,
            url: explorerUrl,
          }
        }

        let tx_status: TRANSACTIONSTATUS = TRANSACTIONSTATUS.PENDING
        const status = parseInt(receipt.status, 16)
        if (status === 1) {
          tx_status = TRANSACTIONSTATUS.SUCCESS
        } else if (status === 0) {
          tx_status = TRANSACTIONSTATUS.FAILED
        }

        const gasUsed = parseInt(receipt.gasUsed, 16).toString()
        const gasPrice = parseInt(receipt.effectiveGasPrice ?? tx.gasPrice ?? '0x0', 16).toString()
        const fee = ethers.formatEther(BigMul(gasUsed, gasPrice).toString())

        return {
          hash: String(receipt.transactionHash || tx.hash || normalizedHash),
          from: String(receipt.from || tx.from || ''),
          to: to,
          value: amount,
          asset: asset,
          fee: fee,
          status: tx_status,
          blockNumber: parseInt(receipt.blockNumber || '0x0', 16),
          url: explorerUrl,
        }
      }

      throw new Error('can not get the transaction of eth')
    } catch (e) {
      console.error(e)
      throw new Error('can not get the transaction of eth')
    }
  }

  static async estimateGas(isMainnet: boolean, txParams: TransactionRequest): Promise<number> {
    try {
      return await estimateEvmGas(this.getChainIds(isMainnet), {
        from: txParams.from as string | undefined,
        to: txParams.to as string | undefined,
        value: txParams.value != null ? String(txParams.value) : undefined,
        data: txParams.data ? String(txParams.data) : undefined,
      })
    } catch (e) {
      console.error(e)
      throw new Error('can not estimate gas of eth')
    }
  }

  static async getGasPrice(isMainnet: boolean): Promise<ETHGasPrice> {
    try {
      const response = await RPC.callRPC(
        this.getChainIds(isMainnet),
        TRANSACTIONFUNCS.GETGASPRICE,
        []
      )
      if (!response || response === null) {
        throw new Error('can not get the gasPrice')
      }

      const gasPrice = new Big(parseInt(response.result, 16))

      if (gasPrice && gasPrice.gt(0)) {
        return {
          slow: gasPrice.mul(0.95).toString(),
          normal: gasPrice.toString(),
          fast: gasPrice.mul(1.2).toString(),
        }
      }

      throw new Error('can not get gasPrice of eth')
    } catch (e) {
      console.error(e)
      throw new Error('can not get gasPrice of eth')
    }
  }

  static async getMaxPriorityFeePerGas(isMainnet: boolean): Promise<ETHMaxPriorityFeePerGas> {
    try {
      const response = await RPC.callRPC(
        this.getChainIds(isMainnet),
        TRANSACTIONFUNCS.MaxPriorityFeePerGas,
        []
      )
      if (!response || response === null) {
        throw new Error('can not get maxPriorityFeePerGas of eth')
      }

      const maxPriorityFeePerGas = new Big(parseInt(response.result, 16))

      if (maxPriorityFeePerGas) {
        return {
          slow: maxPriorityFeePerGas.mul(0.95).toString(),
          normal: maxPriorityFeePerGas.toString(),
          fast: maxPriorityFeePerGas.mul(1.2).toString(),
        }
      }

      throw new Error('can not get maxPriorityFeePerGas of eth')
    } catch (e) {
      console.error(e)
      throw new Error('can not get maxPriorityFeePerGas of eth')
    }
  }

  static async getGasLimit(
    isMainnet: boolean,
    contractAddress: string,
    from: string,
    to: string,
    value: string,
    decimals = 18
  ): Promise<number> {
    return await resolveEvmGasLimit({
      chainIds: this.getChainIds(isMainnet),
      from,
      to,
      value,
      contractAddress,
      decimals,
    })
  }

  static async createTransaction(
    isMainnet: boolean,
    request: CreateEthereumTransaction
  ): Promise<CreateEthereumTransaction> {
    if (request.contractAddress) {
      return await this.createTokenTransaction(isMainnet, request)
    } else {
      return await this.createETHTransaction(isMainnet, request)
    }
  }

  static async createETHTransaction(
    isMainnet: boolean,
    request: CreateEthereumTransaction
  ): Promise<CreateEthereumTransaction> {
    request.value = ethers.parseEther(request.value).toString()
    request.type = 2
    if (request.maxFeePerGas) {
      request.maxFeePerGas = request.maxFeePerGas
    } else {
      const price = await this.getGasPrice(isMainnet)
      request.maxFeePerGas = price.normal
    }

    {
      const limit = await this.getGasLimit(
        isMainnet,
        request.contractAddress as string,
        request.from,
        request.to,
        request.value
      )
      if (!request.gasLimit || Number(request.gasLimit) < limit) {
        request.gasLimit = limit
      }
    }

    if (!request.maxPriorityFeePerGas) {
      const fee = await this.getMaxPriorityFeePerGas(isMainnet)
      request.maxPriorityFeePerGas = fee.normal
    }
    return request
  }

  static async createTokenTransaction(
    isMainnet: boolean,
    request: CreateEthereumTransaction
  ): Promise<CreateEthereumTransaction> {
    const decimals = await this.getTokenDecimals(isMainnet, request.contractAddress as string)
    const recipient = request.to
    const value = ethers.parseUnits(request.value, decimals).toString()
    const data = encodeErc20Transfer(recipient, BigInt(value))
    request.data = data
    request.to = request.contractAddress as string

    if (!request.maxFeePerGas) {
      const price = await this.getGasPrice(isMainnet)
      request.maxFeePerGas = price.normal
    }

    {
      let limit = EVM_TOKEN_GAS_FLOOR
      try {
        const estimated = await this.estimateGas(isMainnet, {
          from: request.from,
          to: request.contractAddress as string,
          value: '0x0',
          data,
        })
        limit = bufferEvmGas(estimated, EVM_TOKEN_GAS_FLOOR)
      } catch {
        /* keep floor */
      }
      if (!request.gasLimit || Number(request.gasLimit) < limit) {
        request.gasLimit = limit
      }
    }

    if (!request.maxPriorityFeePerGas) {
      const fee = await this.getMaxPriorityFeePerGas(isMainnet)
      request.maxPriorityFeePerGas = fee.normal
    }

    request.value = '0'
    request.type = 2

    return request
  }

  static async getNonce(isMainnet: boolean, address: string): Promise<number> {
    try {
      const params = [address, 'latest']
      const response = await RPC.callRPC(
        this.getChainIds(isMainnet),
        TRANSACTIONFUNCS.GETNONCE,
        params
      )

      if (!response || response === null) {
        throw new Error('can not get nonce of eth')
      }

      return parseInt(response.result, 16)
    } catch (e) {
      console.error(e)
      throw new Error('can not get nonce of eth')
    }
  }

  static async getFee(isMainnet: boolean, request: CreateEthereumTransaction): Promise<string> {
    const tx = await this.createTransaction(isMainnet, request)
    if (tx.maxFeePerGas) {
      return ethers.formatEther(BigMul(tx.maxFeePerGas, tx.gasLimit.toString()))
    }

    throw new Error('can not get the gas fee of eth')
  }

  static async sendAccelerateTransaction(
    isMainnet: boolean,
    request: CreateEthereumTransaction
  ): Promise<string> {
    if (!request.privateKey || request.privateKey === '') {
      throw new Error('can not get private key of eth')
    }

    request.value = ethers.parseUnits(request.value).toString()
    request.type = 2

    if (request.maxPriorityFeePerGas) {
      request.maxPriorityFeePerGas = new Big(request.maxPriorityFeePerGas)
        .mul(150)
        .div(100)
        .toString()
    } else {
      const priorityFee = await this.getMaxPriorityFeePerGas(isMainnet)
      request.maxPriorityFeePerGas = priorityFee.normal
    }

    if (request.contractAddress) {
      request.to = request.contractAddress
    }

    try {
      const provider = await this.getProvider(isMainnet)
      const wallet = new ethers.Wallet(request.privateKey, provider)
      const response = await wallet.sendTransaction(request)
      if (response) {
        return response.hash
      }

      throw new Error('can not send transaction of eth')
    } catch (e) {
      console.error(e)
      throw new Error('can not send transaction of eth')
    }
  }

  static async sendTransaction(isMainnet: boolean, request: SendTransaction): Promise<string> {
    if (!request.privateKey || request.privateKey === '') {
      throw new Error('can not get the private key of eth')
    }

    const cRequest: CreateEthereumTransaction = {
      chainId: this.getChainIds(isMainnet),
      from: request.from,
      to: request.to,
      privateKey: request.privateKey,
      value: request.value,
      contractAddress: request.coin.contractAddress,
      gasLimit: request.gasLimit as number,

      maxFeePerGas: request.gasPrice as string,
      maxPriorityFeePerGas: request.maxPriorityFeePerGas,
      nonce: request.nonce,
    }

    let tx = await this.createTransaction(isMainnet, cRequest)
    tx.nonce = tx.nonce ? tx.nonce : await this.getNonce(isMainnet, tx.from)

    try {
      const provider = await this.getProvider(isMainnet)
      const wallet = new ethers.Wallet(request.privateKey, provider)
      const response = await wallet.sendTransaction(cRequest)
      if (response) {
        return response.hash
      }

      throw new Error('can not send the transaction of eth')
    } catch (e) {
      console.error(e)
      throw new Error('can not send the transaction of eth')
    }
  }

  //   static signMessage(privateKey: string, message: string): string {
  //   }

  static async personalSign(privateKey: string, message: string): Promise<string> {
    const wallet = new ethers.Wallet(privateKey)
    const messageBytes = ethers.toUtf8Bytes(message)
    const signature = await wallet.signMessage(messageBytes)
    return signature
  }
}
