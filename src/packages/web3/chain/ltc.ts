import * as bitcoin from 'bitcoinjs-lib';
import axios from 'axios';
import { CHAINIDS, CHAINS, COINS, INNERCHAINNAMES } from '@/packages/constants/blockchain';
import {
  AssetBalance,
  BTCFeeRate,
  ChainAccountType,
  QRCodeText,
  SendTransaction,
  TransactionDetail,
  TRANSACTIONSTATUS,
  TRANSACTIONTYPE,
  UnspentTransactionOutput,
} from '../types';
import * as ecc from 'tiny-secp256k1';
import BIP32Factory from 'bip32';
import { ECPairFactory } from 'ecpair';
import {
  GetBlockchainTxUrl,
  GetBlockCypherApi,
  GetBlockCypherToken,
  GetNodeApi,
} from '@/utils/chain/ltc'
import { BigAdd, BigDiv, BigMul, BigSub, BigIsPositive, BigLt } from '@/utils/number'
import { ethers } from 'ethers'
import {
  mapEsploraTxToDetail,
  mergeEsploraTxDetails,
  satsToCoin,
  summarizeAddressTx,
} from './utxo_tx'

export class LTC {
  static chain = CHAINS.LITECOIN

  static axiosInstance = axios.create({
    timeout: 20000,
    proxy: false,
  })

  private static blockCypherParams() {
    const token = GetBlockCypherToken()
    return token ? { token } : undefined
  }

  static getNetwork(isMainnet: boolean): bitcoin.Network {
    return isMainnet
      ? {
          messagePrefix: '\x19Litecoin Signed Message:\n',
          bech32: 'ltc',
          bip32: {
            public: 0x019da462,
            private: 0x019d9cfe,
          },
          pubKeyHash: 0x30,
          scriptHash: 0x32,
          wif: 0xb0,
        }
      : {
          messagePrefix: '\x19Litecoin Signed Message:\n',
          bech32: 'tltc',
          bip32: {
            public: 0x043587cf,
            private: 0x04358394,
          },
          pubKeyHash: 0x6f,
          scriptHash: 0x3a,
          wif: 0xef,
        };
  }

  static getChainIds(isMainnet: boolean): CHAINIDS {
    return isMainnet ? CHAINIDS.LITECOIN : CHAINIDS.LITECOIN_TESTNET;
  }

  static getChainName(isMainnet: boolean): INNERCHAINNAMES {
    return isMainnet ? INNERCHAINNAMES.LITECOIN : INNERCHAINNAMES.LITECOIN_TESTNET;
  }

  static createAccountBySeed(isMainnet: boolean, seed: Buffer): ChainAccountType {
    bitcoin.initEccLib(ecc);

    let accounts: Array<ChainAccountType> = [];

    const nativeSegwitPath = isMainnet ? `m/84'/0'/0'/0/0` : `m/84'/1'/0'/0/0`;

    try {
      const bip32 = BIP32Factory(ecc);
      const node = bip32.fromSeed(seed, this.getNetwork(isMainnet));

      // nativeSegwit
      const nativeSegwitPrivateKey = node.derivePath(nativeSegwitPath).privateKey?.toString('hex');
      const nativeSegwitAddress = this.getAddressP2wpkhFromPrivateKey(isMainnet, nativeSegwitPrivateKey as string);

      return {
        chain: this.chain,
        address: nativeSegwitAddress as string,
        privateKey: nativeSegwitPrivateKey,
        note: 'LITECOIN',
        isMainnet: isMainnet,
      };
    } catch (e) {
      console.error(e);
      throw new Error('can not create a wallet of ltc');
    }
  }

  static createAccountByPrivateKey(isMainnet: boolean, privateKey: string): ChainAccountType {
    try {
      // nativeSegwit
      const nativeSegwitAddress = this.getAddressP2wpkhFromPrivateKey(isMainnet, privateKey);

      return {
        chain: this.chain,
        address: nativeSegwitAddress as string,
        privateKey: privateKey,
        note: 'NATIVESEGWIT',
        isMainnet: isMainnet,
      };
    } catch (e) {
      console.error(e);
      throw new Error('can not create a wallet of ltc');
    }
  }

  static toWifStaring(isMainnet: boolean, privateKey: string): string {
    const ECPair = ECPairFactory(ecc);
    const privateKeyBytes = Buffer.from(privateKey, 'hex');
    const keyPair = ECPair.fromPrivateKey(privateKeyBytes, { network: this.getNetwork(isMainnet) });
    return keyPair.toWIF();
  }

  // p2wpkh
  static getAddressP2wpkhFromPrivateKey(isMainnet: boolean, privateKey: string): string {
    const ECPair = ECPairFactory(ecc);
    const keyPair = ECPair.fromWIF(this.toWifStaring(isMainnet, privateKey), this.getNetwork(isMainnet));
    const p2wpkh = bitcoin.payments.p2wpkh({ pubkey: keyPair.publicKey, network: this.getNetwork(isMainnet) });
    return p2wpkh.address as string;
  }

  static checkAddress(isMainnet: boolean, address: string): boolean {
    const trimmed = String(address ?? '').trim();
    if (!trimmed) return false;
    try {
      // Taproot-style bech32m addresses need an ECC lib initialized first.
      bitcoin.initEccLib(ecc);
      bitcoin.address.toOutputScript(trimmed, this.getNetwork(isMainnet));
      return true;
    } catch {
      return false;
    }
  }

  static checkQRCodeText(text: string): boolean {
    const regex = `^(${this.getChainName(true)}|${this.getChainName(
      false,
    )}):([^?]+)(\\?token=([^&]+)&amount=((\\d*\\.?\\d+))|\\?amount=((\\d*\\.?\\d+)))$`;

    try {
      const matchText = text.match(regex);
      if (matchText) {
        return true;
      }
      return false;
    } catch (e) {
      console.error(e);
      return false;
    }
  }

  static parseQRCodeText(text: string): QRCodeText {
    const regex = `^(${this.getChainName(true)}|${this.getChainName(
      false,
    )}):([^?]+)(\\?token=([^&]+)&amount=((\\d*\\.?\\d+))|\\?amount=((\\d*\\.?\\d+)))$`;

    try {
      const matchText = text.match(regex);

      let network = 0;
      let networkString = '';
      let address = '';
      let token = '';
      let tokenAddress = '';
      let amount = '';

      if (matchText) {
        networkString = matchText[1];
        address = matchText[2];

        switch (networkString) {
          case INNERCHAINNAMES.LITECOIN:
            network = 1;
            break;
          case INNERCHAINNAMES.LITECOIN_TESTNET:
            network = 2;
            break;
          default:
            throw new Error('Invalid QR code text format');
        }

        amount = matchText[7];
        token = COINS.LTC;
      }

      return {
        network,
        networkString,
        address,
        token,
        tokenAddress,
        amount,
      };
    } catch (e) {
      console.error(e);
      return {} as QRCodeText;
    }
  }

  static generateQRCodeText(isMainnet: boolean, address: string, amount?: string): string {
    let qrcodeText = `${this.getChainName(isMainnet)}:${address}?`;

    amount = amount || '0';

    qrcodeText += `amount=${amount}`;

    return qrcodeText;
  }

  static async getAssetBalance(isMainnet: boolean, address: string, toLTC: boolean = true): Promise<AssetBalance> {
    const items = {} as AssetBalance
    items.LTC = await this.getBalance(isMainnet, address, toLTC)
    return items
  }

  private static async fetchEsploraBalanceSats(baseUrl: string, address: string): Promise<string | null> {
    try {
      const { data } = await this.axiosInstance.get(`${baseUrl}/address/${address}`)
      const chain = data?.chain_stats || {}
      const mempool = data?.mempool_stats || {}
      const confirmed = BigSub(String(chain.funded_txo_sum ?? 0), String(chain.spent_txo_sum ?? 0))
      const pending = BigSub(String(mempool.funded_txo_sum ?? 0), String(mempool.spent_txo_sum ?? 0))
      return BigAdd(confirmed, pending)
    } catch (e) {
      console.warn(`[LTC] esplora address stats failed (${baseUrl})`, e)
      return null
    }
  }

  private static async fetchEsploraUtxoBalanceSats(baseUrl: string, address: string): Promise<string | null> {
    try {
      const { data } = await this.axiosInstance.get(`${baseUrl}/address/${address}/utxo`)
      if (!Array.isArray(data)) return null
      let balance = '0'
      for (const utxo of data) {
        balance = BigAdd(balance, String(utxo?.value ?? 0))
      }
      return balance
    } catch (e) {
      console.warn(`[LTC] esplora utxo balance failed (${baseUrl})`, e)
      return null
    }
  }

  private static async fetchBlockCypherBalanceSats(address: string): Promise<string | null> {
    const base = GetBlockCypherApi(true)
    if (!base) return null
    try {
      const { data } = await this.axiosInstance.get(`${base}/addrs/${address}/balance`, {
        params: this.blockCypherParams(),
      })
      // final_balance includes unconfirmed; matches UI expectation of total holdings.
      const sats = data?.final_balance ?? data?.balance
      if (sats == null || !Number.isFinite(Number(sats))) return null
      return String(sats)
    } catch (e) {
      console.warn('[LTC] BlockCypher balance failed', e)
      return null
    }
  }

  static async getBalance(isMainnet: boolean, address: string, toLTC: boolean = true): Promise<string> {
    const esplora = GetNodeApi(isMainnet)
    let sats =
      (await this.fetchEsploraBalanceSats(esplora, address)) ??
      (await this.fetchEsploraUtxoBalanceSats(esplora, address))

    if (sats == null && isMainnet) {
      sats = await this.fetchBlockCypherBalanceSats(address)
    }

    if (sats == null) {
      console.error('[LTC] all balance endpoints failed', address)
      return '0'
    }
    return toLTC ? BigDiv(sats, '100000000') : sats
  }

  private static parseEsploraUtxos(data: unknown, confirmedOnly = true): UnspentTransactionOutput[] {
    if (!Array.isArray(data)) return []
    const out: UnspentTransactionOutput[] = []
    for (const utxo of data) {
      if (!utxo?.txid || utxo.vout == null || utxo.value == null) continue
      if (confirmedOnly && !utxo.status?.confirmed) continue
      out.push({
        txid: String(utxo.txid),
        vout: Number(utxo.vout),
        value: Number(utxo.value),
      })
    }
    return out
  }

  private static parseBlockCypherUtxos(data: any, confirmedOnly = true): UnspentTransactionOutput[] {
    const refs = [
      ...(Array.isArray(data?.txrefs) ? data.txrefs : []),
      ...(confirmedOnly ? [] : Array.isArray(data?.unconfirmed_txrefs) ? data.unconfirmed_txrefs : []),
    ]
    const out: UnspentTransactionOutput[] = []
    for (const ref of refs) {
      if (!ref?.tx_hash || ref.tx_output_n == null || ref.value == null) continue
      if (ref.spent) continue
      // outputs only (inputs have tx_input_n >= 0)
      if (typeof ref.tx_input_n === 'number' && ref.tx_input_n >= 0) continue
      if (confirmedOnly && Number(ref.confirmations ?? 0) <= 0) continue
      out.push({
        txid: String(ref.tx_hash),
        vout: Number(ref.tx_output_n),
        value: Number(ref.value),
      })
    }
    return out
  }

  private static async fetchBlockCypherUtxos(address: string): Promise<UnspentTransactionOutput[] | null> {
    const base = GetBlockCypherApi(true)
    if (!base) return null
    try {
      const { data } = await this.axiosInstance.get(`${base}/addrs/${address}`, {
        params: {
          ...this.blockCypherParams(),
          unspentOnly: true,
          includeScript: false,
          limit: 2000,
        },
      })
      const confirmed = this.parseBlockCypherUtxos(data, true)
      if (confirmed.length) return confirmed
      const all = this.parseBlockCypherUtxos(data, false)
      return all
    } catch (e) {
      console.warn('[LTC] BlockCypher utxo failed', e)
      return null
    }
  }

  static async getAddressUtxo(isMainnet: boolean, address: string): Promise<UnspentTransactionOutput[]> {
    const esplora = GetNodeApi(isMainnet)
    try {
      const { data } = await this.axiosInstance.get(`${esplora}/address/${address}/utxo`)
      const confirmed = this.parseEsploraUtxos(data, true)
      if (confirmed.length) return confirmed
      return this.parseEsploraUtxos(data, false)
    } catch (e) {
      console.warn(`[LTC] esplora utxo failed (${esplora})`, e)
    }

    if (isMainnet) {
      const fallback = await this.fetchBlockCypherUtxos(address)
      if (fallback) return fallback
    }

    throw new Error('can not get the utxo of ltc')
  }

  static async getCurrentFeeRate(isMainnet: boolean): Promise<BTCFeeRate> {
    // LTC fees are usually low; keep modest defaults if public indexers are down.
    const defaults: BTCFeeRate = {
      fastest: 5,
      halfHour: 2,
      hour: 1,
      economy: 1,
      minimum: 1,
    }

    const normalize = (value: unknown, fallback: number): number => {
      const n = Number(value)
      return Number.isFinite(n) && n > 0 ? Math.max(1, Math.ceil(n)) : fallback
    }

    try {
      const url = `${GetNodeApi(isMainnet)}/v1/fees/recommended`
      const response = await this.axiosInstance.get(url)
      if (response.data) {
        return {
          fastest: normalize(response.data.fastestFee, defaults.fastest),
          halfHour: normalize(response.data.halfHourFee, defaults.halfHour),
          hour: normalize(response.data.hourFee, defaults.hour),
          economy: normalize(response.data.economyFee, defaults.economy),
          minimum: normalize(response.data.minimumFee, defaults.minimum),
        }
      }
    } catch (e) {
      console.warn('[LTC] litecoinspace fee rate unavailable', e)
    }

    if (isMainnet) {
      const base = GetBlockCypherApi(true)
      if (base) {
        try {
          const { data } = await this.axiosInstance.get(base, {
            params: this.blockCypherParams(),
          })
          // BlockCypher quotes sat/kB; convert roughly to sat/vB.
          const perKbToVb = (perKb: unknown, fallback: number) =>
            normalize(Number(perKb) / 1000, fallback)
          return {
            fastest: perKbToVb(data?.high_fee_per_kb, defaults.fastest),
            halfHour: perKbToVb(data?.medium_fee_per_kb, defaults.halfHour),
            hour: perKbToVb(data?.medium_fee_per_kb, defaults.hour),
            economy: perKbToVb(data?.low_fee_per_kb, defaults.economy),
            minimum: perKbToVb(data?.low_fee_per_kb, defaults.minimum),
          }
        } catch (e) {
          console.warn('[LTC] BlockCypher fee rate unavailable', e)
        }
      }
    }

    return defaults
  }

  static async broadcastTransaction(isMainnet: boolean, data: string): Promise<string> {
    try {
      const url = `${GetNodeApi(isMainnet)}/tx`
      const response = await this.axiosInstance.post(url, data, {
        headers: { 'Content-Type': 'text/plain' },
      })
      if (response.data) {
        return typeof response.data === 'string' ? response.data : String(response.data)
      }
    } catch (e) {
      console.warn('[LTC] esplora broadcast failed', e)
      if (!isMainnet) {
        throw new Error('can not broadcast tx of ltc')
      }
    }

    if (isMainnet) {
      const base = GetBlockCypherApi(true)
      if (base) {
        try {
          const response = await this.axiosInstance.post(
            `${base}/txs/push`,
            { tx: data },
            { params: this.blockCypherParams() }
          )
          const hash = response.data?.tx?.hash || response.data?.hash
          if (hash) return String(hash)
        } catch (e) {
          console.error('[LTC] BlockCypher broadcast failed', e)
        }
      }
    }

    throw new Error('can not broadcast tx of ltc')
  }

  private static mapBlockCypherTxToDetail(
    isMainnet: boolean,
    address: string,
    tx: any
  ): TransactionDetail | null {
    if (!tx?.hash) return null

    const addrLower = address.toLowerCase()
    let received = 0
    let sent = 0

    for (const input of tx.inputs || []) {
      const addrs: string[] = input?.addresses || []
      if (addrs.some((a) => String(a).toLowerCase() === addrLower)) {
        sent += Number(input.output_value ?? 0)
      }
    }
    for (const output of tx.outputs || []) {
      const addrs: string[] = output?.addresses || []
      if (addrs.some((a) => String(a).toLowerCase() === addrLower)) {
        received += Number(output.value ?? 0)
      }
    }

    const net = received - sent
    const confirmations = Number(tx.confirmations ?? 0)
    const blockHeight = Number(tx.block_height ?? -1)
    const confirmed =
      confirmations > 0 || (Number.isFinite(blockHeight) && blockHeight > 0)
    const tsRaw = tx.confirmed || tx.received
    const blockTimestamp = tsRaw ? Math.floor(new Date(tsRaw).getTime() / 1000) : 0

    return {
      hash: String(tx.hash),
      value: satsToCoin(Math.abs(net)),
      asset: COINS.LTC,
      fee: satsToCoin(tx.fees ?? 0),
      type: net >= 0 ? TRANSACTIONTYPE.RECEIVED : TRANSACTIONTYPE.SEND,
      status: confirmed ? TRANSACTIONSTATUS.SUCCESS : TRANSACTIONSTATUS.PENDING,
      blockTimestamp: Number.isFinite(blockTimestamp) ? blockTimestamp : 0,
      blockNumber: confirmed && blockHeight > 0 ? blockHeight : 0,
      url: GetBlockchainTxUrl(isMainnet, String(tx.hash)),
    }
  }

  private static async fetchBlockCypherTransactions(
    isMainnet: boolean,
    address: string
  ): Promise<TransactionDetail[] | null> {
    const base = GetBlockCypherApi(true)
    if (!base || !isMainnet) return null
    try {
      const { data } = await this.axiosInstance.get(`${base}/addrs/${address}/full`, {
        params: {
          ...this.blockCypherParams(),
          limit: 50,
        },
      })
      const txs = Array.isArray(data?.txs) ? data.txs : []
      return txs
        .map((tx: any) => this.mapBlockCypherTxToDetail(isMainnet, address, tx))
        .filter((row: TransactionDetail | null): row is TransactionDetail => row != null)
    } catch (e) {
      console.warn('[LTC] BlockCypher transactions failed', e)
      return null
    }
  }

  static async getTransactions(isMainnet: boolean, address: string): Promise<TransactionDetail[]> {
    try {
      const base = GetNodeApi(isMainnet)
      const [confirmedResp, mempoolResp] = await Promise.allSettled([
        this.axiosInstance.get(`${base}/address/${address}/txs`),
        this.axiosInstance.get(`${base}/address/${address}/txs/mempool`),
      ])

      const raw: any[] = []
      if (confirmedResp.status === 'fulfilled' && Array.isArray(confirmedResp.value.data)) {
        raw.push(...confirmedResp.value.data)
      }
      if (mempoolResp.status === 'fulfilled' && Array.isArray(mempoolResp.value.data)) {
        raw.push(...mempoolResp.value.data)
      }

      const mapped = raw
        .map((item) =>
          mapEsploraTxToDetail(address, item, COINS.LTC, (txid) =>
            GetBlockchainTxUrl(isMainnet, txid)
          )
        )
        .filter((row): row is TransactionDetail => row != null)

      if (mapped.length > 0) {
        return mergeEsploraTxDetails(mapped)
      }

      const esploraFailed =
        confirmedResp.status === 'rejected' && mempoolResp.status === 'rejected'
      if (esploraFailed && isMainnet) {
        const fallback = await this.fetchBlockCypherTransactions(isMainnet, address)
        if (fallback) return fallback
      }

      return mergeEsploraTxDetails(mapped)
    } catch (e) {
      console.warn('[LTC] esplora transactions failed', e)
      if (isMainnet) {
        const fallback = await this.fetchBlockCypherTransactions(isMainnet, address)
        if (fallback) return fallback
      }
    }

    return []
  }

  private static async fetchBlockCypherTransactionDetail(
    isMainnet: boolean,
    hash: string,
    address?: string
  ): Promise<TransactionDetail | null> {
    const base = GetBlockCypherApi(true)
    if (!base || !isMainnet) return null
    try {
      const { data } = await this.axiosInstance.get(`${base}/txs/${hash}`, {
        params: this.blockCypherParams(),
      })
      if (!data?.hash) return null
      if (address) {
        return this.mapBlockCypherTxToDetail(isMainnet, address, data)
      }
      const confirmations = Number(data.confirmations ?? 0)
      const blockHeight = Number(data.block_height ?? -1)
      const confirmed =
        confirmations > 0 || (Number.isFinite(blockHeight) && blockHeight > 0)
      const tsRaw = data.confirmed || data.received
      const blockTimestamp = tsRaw ? Math.floor(new Date(tsRaw).getTime() / 1000) : 0
      return {
        hash: String(data.hash),
        asset: COINS.LTC,
        fee: satsToCoin(data.fees ?? 0),
        status: confirmed ? TRANSACTIONSTATUS.SUCCESS : TRANSACTIONSTATUS.PENDING,
        blockTimestamp: Number.isFinite(blockTimestamp) ? blockTimestamp : 0,
        blockNumber: confirmed && blockHeight > 0 ? blockHeight : 0,
        url: GetBlockchainTxUrl(isMainnet, String(data.hash)),
      }
    } catch (e) {
      console.warn('[LTC] BlockCypher tx detail failed', e)
      return null
    }
  }

  static async getTransactionDetail(
    isMainnet: boolean,
    hash: string,
    address?: string
  ): Promise<TransactionDetail> {
    try {
      const url = `${GetNodeApi(isMainnet)}/tx/${hash}`
      const response = await this.axiosInstance.get(url)
      if (response.data) {
        let status = TRANSACTIONSTATUS.PENDING
        if (response.data.status.confirmed) {
          status = TRANSACTIONSTATUS.SUCCESS
        }

        let blockTimestamp = 0,
          blockNumber = 0
        if (response.data.status.confirmed) {
          blockTimestamp = response.data.status.block_time
          blockNumber = response.data.status.block_height
        }

        const explorerUrl = GetBlockchainTxUrl(isMainnet, response.data.txid)
        const feeCoin = satsToCoin(response.data.fee)

        if (address) {
          const { type: txType, valueCoin } = summarizeAddressTx(address, response.data)
          return {
            hash: response.data.txid,
            value: valueCoin,
            asset: COINS.LTC,
            fee: feeCoin,
            type: txType,
            status: status,
            blockTimestamp: blockTimestamp,
            blockNumber: blockNumber,
            url: explorerUrl,
          }
        }

        return {
          hash: response.data.txid,
          asset: COINS.LTC,
          fee: feeCoin,
          status: status,
          blockTimestamp: blockTimestamp,
          blockNumber: blockNumber,
          url: explorerUrl,
        }
      }
    } catch (e) {
      console.warn('[LTC] esplora tx detail failed', e)
    }

    const fallback = await this.fetchBlockCypherTransactionDetail(isMainnet, hash, address)
    if (fallback) return fallback

    throw new Error('can not get the transaction of ltc')
  }

  static async sendTransaction(isMainnet: boolean, req: SendTransaction): Promise<string> {
    try {
      bitcoin.initEccLib(ecc);

      const ECPair = ECPairFactory(ecc);
      const keyPair = ECPair.fromWIF(this.toWifStaring(isMainnet, req.privateKey), this.getNetwork(isMainnet));

      // only support NATIVESEGWIT right now
      const p2wpkh = bitcoin.payments.p2wpkh({ pubkey: keyPair.publicKey, network: this.getNetwork(isMainnet) });
      let script = p2wpkh.output as Buffer;

      const txb = new bitcoin.Psbt({ network: this.getNetwork(isMainnet) });
      txb.setVersion(2);
      txb.setLocktime(0);

      let totalBalance = '0';
      const utxos = await this.getAddressUtxo(isMainnet, req.from);

      if (utxos && utxos.length > 0) {
        for (const item of utxos) {
          totalBalance = BigAdd(totalBalance, item.value.toString());

          txb.addInput({
            hash: item.txid,
            index: item.vout,
            witnessUtxo: {
              script: script,
              value: item.value,
            },
          });
        }
      }

      const sendBalance = parseInt(ethers.parseUnits(req.value, 8).toString(), 10);
      const feeRate = req.feeRate ? req.feeRate : (await this.getCurrentFeeRate(isMainnet)).fastest;
      const numInputs = utxos.length;
      const numOutputs = 2;
      const size = this.estimateVirtualSize(numInputs, numOutputs);
      const feeBalance = BigMul(size.toString(), feeRate.toString());

      const remainValue = BigSub(BigSub(totalBalance, String(sendBalance)), feeBalance);
      if (BigLt(remainValue, '0')) {
        throw new Error('can not create the transactions of ltc');
      }

      txb.addOutput({
        address: req.to,
        value: sendBalance,
      });

      if (BigIsPositive(remainValue)) {
        txb.addOutput({
          address: req.from,
          value: parseInt(remainValue, 10),
        });
      }

      txb.signAllInputs(keyPair);
      txb.finalizeAllInputs();

      const tx = txb.extractTransaction();
      const txid = await this.broadcastTransaction(isMainnet, tx.toHex());
      return txid;
    } catch (e) {
      console.error(e);
      throw new Error('can not create the transactions of ltc');
    }
  }

  static estimateVirtualSize(numInputs: number, numOutputs: number): number {
    // Fixed part (version, input count, output count, lock time): approx. 10.5 v Bytes
    const baseSize = 10.5;

    // Each input: txid (32) + vout (4) + sequence (4) + witness data (1 + 64) ≈ 41 vBytes + 16.25 vBytes (witness discount)
    const inputSize = numInputs * (41 + 16.25); // about 57.25 vBytes

    // Each output: Amount (8) + script length (1) + script (32 for P2 TR) ≈ 43 v Bytes
    const outputSize = numOutputs * 43;

    return Math.ceil(baseSize + inputSize + outputSize);
  }
}
