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
  CreateTronTransaction,
  EthereumTransactionDetail,
  QRCodeText,
  SendTransaction,
  TransactionDetail,
  TRANSACTIONSTATUS,
} from '../types'
import { HDKey } from 'ethereum-cryptography/hdkey'
import { TronWeb } from 'tronweb'
import { ethers } from 'ethers'
import {
  FindDecimalsByChainIdsAndContractAddress,
  FindTokenByChainIdsAndContractAddress,
} from '@/utils/web3'
import { TRC20Abi } from '../abi/trc20'
import { GetBlockchainTxUrl } from '@/utils/chain/tron'
import { BLOCKSCAN } from '../block_scan'
// import { SignedTransaction } from 'tronweb/lib/esm/types';
import { Types } from 'tronweb'
import { BigAdd } from '@/utils/number'

export class TRON {
  static chain = CHAINS.TRON

  static axiosInstance = axios.create({
    timeout: 50000,
  })

  static getChainIds(isMainnet: boolean): CHAINIDS {
    return isMainnet ? CHAINIDS.TRON : CHAINIDS.TRON_NILE
  }

  static getChainName(isMainnet: boolean): INNERCHAINNAMES {
    return isMainnet ? INNERCHAINNAMES.TRON : INNERCHAINNAMES.TRON_NILE
  }

  static async getTronClient(isMainnet: boolean) {
    return new TronWeb({
      fullHost: isMainnet ? 'https://api.trongrid.io' : 'https://nile.trongrid.io',
      headers: {
        'TRON-PRO-API-KEY': isMainnet
          ? process.env.TRON_API_KEY_MAINNET
          : process.env.TRON_API_KEY_NILE,
      },
    })
  }

  static createAccountBySeed(isMainnet: boolean, seed: Buffer): ChainAccountType {
    const path = `m/44'/195'/0'/0/0`

    try {
      const hdkey = HDKey.fromMasterSeed(Uint8Array.from(seed)).derive(path)

      const privateKey = Buffer.from(hdkey.privateKey as Uint8Array).toString('hex')
      const address = TronWeb.address.fromPrivateKey(privateKey) as string

      return {
        chain: this.chain,
        address: address,
        privateKey: privateKey,
        note: 'TRON',
        isMainnet: isMainnet,
      }
    } catch (e) {
      console.error(e)
      throw new Error('can not create a wallet of tron')
    }
  }

  static createAccountByPrivateKey(isMainnet: boolean, privateKey: string): ChainAccountType {
    try {
      const address = TronWeb.address.fromPrivateKey(privateKey) as string

      return {
        chain: this.chain,
        address: address,
        privateKey: privateKey,
        note: 'TRON',
        isMainnet: isMainnet,
      }
    } catch (e) {
      console.error(e)
      throw new Error('can not create a wallet of tron')
    }
  }

  static checkAddress(address: string): boolean {
    try {
      const trimmed = String(address ?? '').trim()
      if (!trimmed) return false
      return TronWeb.isAddress(trimmed)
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
          case INNERCHAINNAMES.TRON:
            network = 1
            break
          case INNERCHAINNAMES.TRON_NILE:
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
          token = COINS.TRX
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
      items.TRX = await this.getTRXBalance(isMainnet, address)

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
      throw new Error('can not get the asset balance of tron')
    }
  }

  static async getTRXBalance(isMainnet: boolean, address: string): Promise<string> {
    try {
      const tronWeb = await this.getTronClient(isMainnet)
      const balance = await tronWeb.trx.getBalance(address)
      return tronWeb.fromSun(balance).toString()
    } catch (e) {
      console.error(e)
      throw new Error('can not get the trx balance of tron')
    }
  }

  static async getTokenBalance(
    isMainnet: boolean,
    address: string,
    contractAddress: string
  ): Promise<string> {
    try {
      const tronWeb = await this.getTronClient(isMainnet)
      tronWeb.setAddress(contractAddress)
      const contract = tronWeb.contract(TRC20Abi, contractAddress)
      const result = await contract.balanceOf(address).call()
      const tokenDecimals = await this.getTokenDecimals(isMainnet, contractAddress)
      return ethers.formatUnits(result, tokenDecimals)
    } catch (e) {
      console.error(e)
      throw new Error('can not get the token balance of tron')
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
      const tronWeb = await this.getTronClient(isMainnet)
      tronWeb.setAddress(contractAddress)

      const contract = tronWeb.contract(TRC20Abi, contractAddress)
      const decimals = await contract.decimals().call()
      return decimals
    } catch (e) {
      console.error(e)
      throw new Error('can not get the decimals of tron')
    }
  }

  static async getTransactionDetail(isMainnet: boolean, hash: string): Promise<TransactionDetail> {
    try {
      const tronWeb = await this.getTronClient(isMainnet)
      const explorerUrl = GetBlockchainTxUrl(isMainnet, hash)
      const chainIds = this.getChainIds(isMainnet)

      const [transaction, transactionInfo]: any = await Promise.all([
        tronWeb.trx.getTransaction(hash),
        tronWeb.trx.getTransactionInfo(hash),
      ])

      if (!transaction?.raw_data?.contract?.[0] || !transaction?.ret?.[0]) {
        throw new Error('empty tron transaction')
      }

      const contract = transaction.raw_data.contract[0]
      const fromHex = contract.parameter?.value?.owner_address
      const status =
        transaction.ret[0].contractRet === 'SUCCESS'
          ? TRANSACTIONSTATUS.SUCCESS
          : transactionInfo?.blockNumber
            ? TRANSACTIONSTATUS.FAILED
            : TRANSACTIONSTATUS.PENDING

      const type = contract.type
      let to = ''
      let amount = '0'
      let asset: COINS | string = COINS.TRX

      if (type === 'TransferContract') {
        to = await this.fromBase58Address(isMainnet, contract.parameter.value.to_address)
        amount = String(TronWeb.fromSun(contract.parameter.value.amount ?? 0))
        asset = COINS.TRX
      } else if (type === 'TriggerSmartContract') {
        const data = String(contract.parameter.value.data || '')
        const contractHex = String(contract.parameter.value.contract_address || '')
        const contractBase58 = await this.fromBase58Address(isMainnet, contractHex)
        const decodeData = this.decodeTokenTransfer(data)
        if (!decodeData) {
          throw new Error('unsupported tron contract call (not TRC20 transfer)')
        }

        // AbiCoder yields 0x…; TronWeb accepts it / 41-prefixed hex for base58.
        to = await this.fromBase58Address(isMainnet, decodeData.address)
        const token =
          (contractBase58 &&
            FindTokenByChainIdsAndContractAddress(chainIds, contractBase58)) ||
          undefined
        const decimals =
          token?.decimals && token.decimals > 0
            ? token.decimals
            : await this.getTokenDecimals(isMainnet, contractBase58 || contractHex)
        amount = ethers.formatUnits(decodeData.value, decimals)
        asset = token?.symbol || COINS.USDT
      } else {
        throw new Error(`unsupported tron contract type: ${type}`)
      }

      return {
        blockNumber: transactionInfo?.blockNumber || 0,
        blockTimestamp: transactionInfo?.blockTimeStamp || 0,
        hash: hash,
        from: await this.fromBase58Address(isMainnet, fromHex),
        to,
        value: amount.toString(),
        status: status,
        fee: String(TronWeb.fromSun(transactionInfo?.fee ?? 0)),
        url: explorerUrl,
        asset: String(asset),
      }
    } catch (e) {
      console.error(e)
      throw new Error('can not get the transaction of tron')
    }
  }

  static async getTransactions(
    isMainnet: boolean,
    address: string,
    symbol?: string
  ): Promise<EthereumTransactionDetail[]> {
    try {
      symbol = symbol ? symbol : ''

      const url = `${BLOCKSCAN.baseUrl}/node/tron/getTransactions?chain_id=${this.getChainIds(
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
      // throw new Error('can not get the transactions of tron');
    }
  }

  static decodeTokenTransfer(txData: string): any {
    if (txData.slice(0, 8) !== 'a9059cbb') {
      return null
    }
    try {
      const abiCoder = new ethers.AbiCoder()
      const decodedData = abiCoder.decode(['address', 'uint256'], '0x' + txData.slice(8))
      const [address, value] = decodedData
      return { address, value }
    } catch (e) {
      console.error(e)
      return null
    }
  }

  static async fromBase58Address(isMainnet: boolean, address: string): Promise<string> {
    try {
      const tronWeb = await this.getTronClient(isMainnet)
      const tronAddress = tronWeb.address.fromHex(address)
      return tronAddress
    } catch (e) {
      console.error(e)
      return ''
    }
  }

  static async getAccountResource(isMainnet: boolean, address: string): Promise<any> {
    try {
      const tronWeb = await this.getTronClient(isMainnet)

      const tronAccountResource = await tronWeb.trx.getAccountResources(address)

      const freeNetLimit = tronAccountResource.freeNetLimit ? tronAccountResource.freeNetLimit : 0
      const netLimit = tronAccountResource.NetLimit ? tronAccountResource.NetLimit : 0
      const freeNetUsed = tronAccountResource.freeNetUsed ? tronAccountResource.freeNetUsed : 0
      const netUsed = tronAccountResource.NetUsed ? tronAccountResource.NetUsed : 0
      const energyLimit = tronAccountResource.EnergyLimit ? tronAccountResource.EnergyLimit : 0
      const energyUsed = tronAccountResource.EnergyUsed ? tronAccountResource.EnergyUsed : 0

      const bandwidthTotal = Number(BigAdd(String(freeNetLimit), String(netLimit)))
      const bandwidthUsed = Number(BigAdd(String(freeNetUsed), String(netUsed)))
      const bandwidthLeft = Math.max(0, bandwidthTotal - bandwidthUsed)
      const energyLeft = Math.max(0, Number(energyLimit) - Number(energyUsed))

      return {
        bandwidth: String(bandwidthLeft),
        energy: String(energyLeft),
        bandwidthTotal: String(bandwidthTotal),
        energyTotal: String(energyLimit),
      }
    } catch (e) {
      console.error(e)
      return ''
    }
  }

  /**
   * Estimate burnable TRX fees from chain params.
   * - slow/nativeWithBandwidth: ~0 when free bandwidth covers a TRX transfer
   * - normal/native: TRX transfer paid fully in bandwidth burn
   * - fast/token: typical TRC20 (USDT-like) energy + bandwidth burn
   */
  static async getFeeRate(isMainnet: boolean): Promise<{
    slow: string
    normal: string
    fast: string
    native: string
    token: string
  }> {
    const TRX_BANDWIDTH = 268
    const TRC20_BANDWIDTH = 345
    const TRC20_ENERGY = 65_000

    let bandwidthPriceSun = 1000
    let energyPriceSun = 100

    try {
      const tronWeb = await this.getTronClient(isMainnet)
      const params = await tronWeb.trx.getChainParameters()
      for (const item of params || []) {
        if (item?.key === 'getTransactionFee' && item.value != null) {
          bandwidthPriceSun = Number(item.value) || bandwidthPriceSun
        }
        if (item?.key === 'getEnergyFee' && item.value != null) {
          energyPriceSun = Number(item.value) || energyPriceSun
        }
      }
    } catch (e) {
      console.warn('[TRON] getChainParameters failed, using default prices', e)
    }

    const nativeSun = TRX_BANDWIDTH * bandwidthPriceSun
    const tokenSun = TRC20_BANDWIDTH * bandwidthPriceSun + TRC20_ENERGY * energyPriceSun
    const native = String(TronWeb.fromSun(nativeSun))
    const token = String(TronWeb.fromSun(tokenSun))

    return {
      slow: '0',
      normal: native,
      fast: token,
      native,
      token,
    }
  }

  static async createTransaction(
    isMainnet: boolean,
    request: CreateTronTransaction
  ): Promise<Types.SignedTransaction> {
    if (request.contractAddress) {
      return await this.createTokenTransaction(isMainnet, request)
    } else {
      return await this.createTRXTransaction(isMainnet, request)
    }
  }

  /**
   * Build an unsigned smart-contract call for Account Permission multi-sign.
   * Used by CREATE2 multisig sweep (`deployDeposit` / `sweepToken`).
   */
  static async buildUnsignedContractCall(
    isMainnet: boolean,
    request: {
      from: string
      contractAddress: string
      functionSelector: string
      parameter: Array<{ type: string; value: string | number }>
      permissionId?: number
      feeLimit?: number
      callValue?: number
    }
  ): Promise<Types.Transaction> {
    const tronWeb = await this.getTronClient(isMainnet)
    const permissionId = Number(request.permissionId ?? 2)
    const triggered = await tronWeb.transactionBuilder.triggerSmartContract(
      request.contractAddress,
      request.functionSelector,
      {
        feeLimit: request.feeLimit ?? 100_000_000,
        callValue: request.callValue ?? 0,
      },
      request.parameter,
      request.from
    )
    if (!triggered?.result?.result || !triggered.transaction) {
      const msg =
        triggered?.result?.message ||
        (triggered as { message?: string })?.message ||
        'can not build unsigned contract call'
      throw new Error(String(msg))
    }
    const transaction = triggered.transaction as Types.Transaction
    if (transaction?.raw_data?.contract?.[0]) {
      ;(transaction.raw_data.contract[0] as { Permission_id?: number }).Permission_id =
        permissionId
    }
    return transaction
  }

  /**
   * Build an unsigned TRX or TRC20 transfer for Account Permission multi-sign.
   * Does not require a private key; sets Permission_id when provided.
   */
  static async buildUnsignedTransfer(
    isMainnet: boolean,
    request: {
      from: string
      to: string
      value: string
      contractAddress?: string
      permissionId?: number
      feeLimit?: number
    }
  ): Promise<Types.Transaction> {
    const tronWeb = await this.getTronClient(isMainnet)
    const permissionId = Number(request.permissionId ?? 2)
    let transaction: Types.Transaction

    if (request.contractAddress) {
      const decimals = await this.getTokenDecimals(isMainnet, request.contractAddress)
      const value = ethers.parseUnits(request.value, decimals)
      const options = {
        feeLimit: request.feeLimit ?? 80_000_000,
        callValue: 0,
      }
      const parameter = [
        { type: 'address', value: request.to },
        { type: 'uint256', value: value },
      ]
      const triggered = await tronWeb.transactionBuilder.triggerSmartContract(
        request.contractAddress,
        'transfer(address,uint256)',
        options,
        parameter,
        request.from
      )
      if (!triggered?.transaction) {
        throw new Error('can not build unsigned TRC20 transfer')
      }
      transaction = triggered.transaction
    } else {
      const value = ethers.parseUnits(request.value, 6)
      const sunStr = value.toString()
      if (BigInt(sunStr) > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new Error('TRX amount exceeds precision-safe transfer range')
      }
      transaction = await tronWeb.transactionBuilder.sendTrx(
        request.to,
        Number(sunStr),
        request.from
      )
    }

    if (transaction?.raw_data?.contract?.[0]) {
      ;(transaction.raw_data.contract[0] as { Permission_id?: number }).Permission_id =
        permissionId
    }
    return transaction
  }

  static async multiSignTransfer(
    isMainnet: boolean,
    transaction: Types.Transaction,
    privateKey: string,
    permissionId = 2
  ): Promise<Types.Transaction> {
    const tronWeb = await this.getTronClient(isMainnet)
    tronWeb.setPrivateKey(privateKey)
    return (await tronWeb.trx.multiSign(
      transaction,
      privateKey,
      permissionId
    )) as Types.Transaction
  }

  static async broadcastSignedTransaction(
    isMainnet: boolean,
    transaction: Types.Transaction
  ): Promise<string> {
    const tronWeb = await this.getTronClient(isMainnet)
    const receipt = await tronWeb.trx.sendRawTransaction(transaction as Types.SignedTransaction)
    if (receipt && receipt.result) {
      const meta = receipt as {
        transaction?: { txID?: string }
        txid?: string
      }
      return String(meta.transaction?.txID || meta.txid || '')
    }
    throw new Error(
      String(receipt?.message || receipt?.code || 'can not broadcast tron transaction')
    )
  }

  static async createTokenTransaction(
    isMainnet: boolean,
    request: CreateTronTransaction
  ): Promise<Types.SignedTransaction> {
    try {
      if (!request.contractAddress || request.contractAddress === '') {
        throw new Error('can not get the contractAddress of tron')
      }

      const tronWeb = await this.getTronClient(isMainnet)
      tronWeb.setPrivateKey(request.privateKey as string)

      const decimals = await this.getTokenDecimals(isMainnet, request.contractAddress)
      const value = ethers.parseUnits(request.value, decimals)

      const abi = 'transfer(address,uint256)'

      const options = {
        feeLimit: 80000000,
        callValue: 0,
      }
      const parameter = [
        { type: 'address', value: request.to },
        { type: 'uint256', value: value },
      ]
      const transaction = await tronWeb.transactionBuilder.triggerSmartContract(
        request.contractAddress,
        abi,
        options,
        parameter,
        tronWeb.defaultAddress.hex as string
      )
      return await tronWeb.trx.sign(transaction.transaction)
    } catch (e) {
      console.error(e)
      throw new Error('can not create the token transactions of tron')
    }
  }

  static async createTRXTransaction(
    isMainnet: boolean,
    request: CreateTronTransaction
  ): Promise<Types.SignedTransaction> {
    try {
      const tronWeb = await this.getTronClient(isMainnet)
      tronWeb.setPrivateKey(request.privateKey as string)

      const value = ethers.parseUnits(request.value, 6)
      const sunStr = value.toString()
      // TronWeb sendTrx expects a JS number (sun). Reject amounts outside safe integer range.
      if (BigInt(sunStr) > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new Error('TRX amount exceeds precision-safe transfer range')
      }

      const transaction = await tronWeb.transactionBuilder.sendTrx(
        request.to,
        Number(sunStr),
        request.from
      )

      return await tronWeb.trx.sign(transaction)
    } catch (e) {
      console.error(e)
      throw new Error('can not create the trx transactions of tron')
    }
  }

  static async sendTransaction(isMainnet: boolean, request: SendTransaction): Promise<string> {
    if (!request.privateKey || request.privateKey === '') {
      throw new Error('can not get the private key of tron')
    }

    const cRequest: CreateTronTransaction = {
      privateKey: request.privateKey,
      from: request.from,
      to: request.to,
      value: request.value,
      contractAddress: request.coin.contractAddress,
    }

    try {
      const tronWeb = await this.getTronClient(isMainnet)
      const tx = await this.createTransaction(isMainnet, cRequest)
      const receipt = await tronWeb.trx.sendRawTransaction(tx)
      if (receipt && receipt.result) {
        return receipt.transaction.txID
      }

      throw new Error('can not send the transaction of tron')
    } catch (e) {
      console.error(e)
      throw new Error('can not send the transaction of tron')
    }
  }
}
