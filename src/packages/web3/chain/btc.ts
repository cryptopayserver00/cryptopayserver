import * as bitcoin from 'bitcoinjs-lib';
import { toXOnly } from 'bitcoinjs-lib/src/psbt/bip371';
import { CHAINIDS, CHAINS, COINS, INNERCHAINNAMES } from '@/packages/constants/blockchain';
import {
  AssetBalance,
  BTCFeeRate,
  BTCTYPE,
  ChainAccountType,
  QRCodeText,
  SendTransaction,
  TransactionDetail,
  TRANSACTIONSTATUS,
  TRANSACTIONTYPE,
  UnspentTransactionOutput,
} from '../types';
import BIP32Factory from 'bip32';
import * as ecc from 'tiny-secp256k1';
import { ECPairFactory } from 'ecpair';
import axios from 'axios';
import { BigAdd, BigSub, BigDiv, BigMul, BigIsPositive, BigLt } from '@/utils/number';
import { ethers } from 'ethers';
import { GetBlockchainTxUrl, GetBlockstreamApi, GetNodeApi } from '@/utils/chain/btc';
import {
  mapEsploraTxToDetail,
  mergeEsploraTxDetails,
  satsToCoin,
  summarizeAddressTx,
} from './utxo_tx';

export class BTC {
  static chain = CHAINS.BITCOIN;

  // proxy:false — avoid system http_proxy breaking mempool/blockstream (ECONNRESET → fake 0 balance)
  static axiosInstance = axios.create({
    timeout: 50000,
    proxy: false,
  });

  static getNetwork(isMainnet: boolean): bitcoin.Network {
    return isMainnet ? bitcoin.networks.bitcoin : bitcoin.networks.testnet;
  }

  static getChainIds(isMainnet: boolean): CHAINIDS {
    return isMainnet ? CHAINIDS.BITCOIN : CHAINIDS.BITCOIN_TESTNET;
  }

  static getChainName(isMainnet: boolean): INNERCHAINNAMES {
    return isMainnet ? INNERCHAINNAMES.BITCOIN : INNERCHAINNAMES.BITCOIN_TESTNET;
  }

  static getType(note: string): BTCTYPE {
    switch (note) {
      case 'NATIVESEGWIT':
        return BTCTYPE.NATIVESEGWIT;
      case 'NESTEDSEGWIT':
        return BTCTYPE.NESTEDSEGWIT;
      case 'TAPROOT':
        return BTCTYPE.TAPROOT;
      case 'LEGACY':
        return BTCTYPE.LEGACY;
      default:
        throw new Error('Not support the BTCTYPE');
    }
  }

  // For the wallet
  // Four type support: Native Segwit, Nested Segwit, Taproot, Legacy
  static createAccountBySeed(isMainnet: boolean, seed: Buffer): ChainAccountType[] {
    bitcoin.initEccLib(ecc);

    let accounts: Array<ChainAccountType> = [];

    const nativeSegwitPath = isMainnet ? `m/84'/0'/0'/0/0` : `m/84'/1'/0'/0/0`;
    const nestedSegwitPath = isMainnet ? `m/49'/0'/0'/0/0` : `m/49'/1'/0'/0/0`;
    const taprootPath = isMainnet ? `m/86'/0'/0'/0/0` : `m/86'/1'/0'/0/0`;
    const legacyPath = isMainnet ? `m/44'/0'/0'/0/0` : `m/44'/1'/0'/0/0`;

    try {
      const bip32 = BIP32Factory(ecc);
      const node = bip32.fromSeed(seed, this.getNetwork(isMainnet));

      // nativeSegwit
      const nativeSegwitPrivateKey = node.derivePath(nativeSegwitPath).privateKey?.toString('hex');
      // node.derivePath(nativeSegwitPath).toWIF()
      const nativeSegwitAddress = this.getAddressP2wpkhFromPrivateKey(isMainnet, nativeSegwitPrivateKey as string);

      accounts.push({
        chain: this.chain,
        address: nativeSegwitAddress as string,
        privateKey: nativeSegwitPrivateKey,
        note: BTCTYPE.NATIVESEGWIT,
        isMainnet: isMainnet,
      });

      // nestedSegwit
      const nestedSegwitPrivateKey = node.derivePath(nestedSegwitPath).privateKey?.toString('hex');
      const nestedSegwitAddress = this.getAddressP2shP2wpkhFromPrivateKey(isMainnet, nestedSegwitPrivateKey as string);

      accounts.push({
        chain: this.chain,
        address: nestedSegwitAddress as string,
        privateKey: nestedSegwitPrivateKey,
        note: BTCTYPE.NESTEDSEGWIT,
        isMainnet: isMainnet,
      });

      // taproot
      const taprootPrivateKey = node.derivePath(taprootPath).privateKey?.toString('hex');
      const taprootAddress = this.getAddressP2trFromPrivateKey(isMainnet, taprootPrivateKey as string);

      accounts.push({
        chain: this.chain,
        address: taprootAddress as string,
        privateKey: taprootPrivateKey,
        note: BTCTYPE.TAPROOT,
        isMainnet: isMainnet,
      });

      // legacy
      const legacyPrivateKey = node.derivePath(legacyPath).privateKey?.toString('hex');
      const legacyAddress = this.getAddressP2pkhFromPrivateKey(isMainnet, legacyPrivateKey as string);

      accounts.push({
        chain: this.chain,
        address: legacyAddress as string,
        privateKey: legacyPrivateKey,
        note: BTCTYPE.LEGACY,
        isMainnet: isMainnet,
      });

      return accounts;
    } catch (e) {
      console.error(e);
      throw new Error('can not create a wallet of btc');
    }
  }

  static createAccountByPrivateKey(isMainnet: boolean, privateKey: string): Array<ChainAccountType> {
    try {
      let accounts: Array<ChainAccountType> = [];

      // nativeSegwit
      const nativeSegwitAddress = this.getAddressP2wpkhFromPrivateKey(isMainnet, privateKey);

      accounts.push({
        chain: this.chain,
        address: nativeSegwitAddress as string,
        privateKey: privateKey,
        note: 'Native Segwit',
        isMainnet: isMainnet,
      });

      // nestedSegwit
      const nestedSegwitAddress = this.getAddressP2shP2wpkhFromPrivateKey(isMainnet, privateKey);

      accounts.push({
        chain: this.chain,
        address: nestedSegwitAddress as string,
        privateKey: privateKey,
        note: 'Nested Segwit',
        isMainnet: isMainnet,
      });

      // taproot
      const taprootAddress = this.getAddressP2trFromPrivateKey(isMainnet, privateKey);

      accounts.push({
        chain: this.chain,
        address: taprootAddress as string,
        privateKey: privateKey,
        note: 'Taproot',
        isMainnet: isMainnet,
      });

      // legacy
      const legacyAddress = this.getAddressP2pkhFromPrivateKey(isMainnet, privateKey);

      accounts.push({
        chain: this.chain,
        address: legacyAddress as string,
        privateKey: privateKey,
        note: 'Legacy',
        isMainnet: isMainnet,
      });

      return accounts;
    } catch (e) {
      console.error(e);
      throw new Error('can not create a wallet of btc');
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

  // p2sh-p2wpkh
  static getAddressP2shP2wpkhFromPrivateKey(isMainnet: boolean, privateKey: string): string {
    const ECPair = ECPairFactory(ecc);
    const keyPair = ECPair.fromWIF(this.toWifStaring(isMainnet, privateKey), this.getNetwork(isMainnet));
    const p2 = bitcoin.payments.p2sh({
      redeem: bitcoin.payments.p2wpkh({ pubkey: keyPair.publicKey, network: this.getNetwork(isMainnet) }),
      network: this.getNetwork(isMainnet),
    });
    return p2.address as string;
  }

  // p2tr
  static getAddressP2trFromPrivateKey(isMainnet: boolean, privateKey: string): string {
    const ECPair = ECPairFactory(ecc);
    const keyPair = ECPair.fromWIF(this.toWifStaring(isMainnet, privateKey), this.getNetwork(isMainnet));
    const p2tr = bitcoin.payments.p2tr({
      internalPubkey: keyPair.publicKey.subarray(1, 33),
      network: this.getNetwork(isMainnet),
    });

    return p2tr.address as string;
  }

  // p2pkh
  static getAddressP2pkhFromPrivateKey(isMainnet: boolean, privateKey: string): string {
    const ECPair = ECPairFactory(ecc);
    const keyPair = ECPair.fromWIF(this.toWifStaring(isMainnet, privateKey), this.getNetwork(isMainnet));
    const p2pkh = bitcoin.payments.p2pkh({ pubkey: keyPair.publicKey, network: this.getNetwork(isMainnet) });
    p2pkh.output;
    return p2pkh.address as string;
  }

  // For the transaction
  static checkAddress(isMainnet: boolean, address: string): boolean {
    const trimmed = String(address ?? '').trim();
    if (!trimmed) return false;
    try {
      // Taproot (bc1p / tb1p) needs an ECC lib; legacy/segwit still work after init.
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
          case INNERCHAINNAMES.BITCOIN:
            network = 1;
            break;
          case INNERCHAINNAMES.BITCOIN_TESTNET:
            network = 2;
            break;
          default:
            throw new Error('Invalid QR code text format');
        }

        amount = matchText[7];
        token = COINS.BTC;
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

  static async getAssetBalance(isMainnet: boolean, address: string, toBTC: boolean = true): Promise<AssetBalance> {
    let items = {} as AssetBalance;
    items.BTC = await this.getBalance(isMainnet, address, toBTC);
    return items;
  }

  /** Esplora address balance in sats (confirmed + mempool), matching explorer totals. */
  private static async fetchEsploraBalanceSats(baseUrl: string, address: string): Promise<string | null> {
    try {
      const { data } = await this.axiosInstance.get(`${baseUrl}/address/${address}`)
      const chain = data?.chain_stats || {}
      const mempool = data?.mempool_stats || {}
      const confirmed = BigSub(
        String(chain.funded_txo_sum ?? 0),
        String(chain.spent_txo_sum ?? 0)
      )
      const pending = BigSub(
        String(mempool.funded_txo_sum ?? 0),
        String(mempool.spent_txo_sum ?? 0)
      )
      return BigAdd(confirmed, pending)
    } catch (e) {
      console.warn(`[BTC] address stats failed (${baseUrl})`, e)
      return null
    }
  }

  private static async fetchEsploraUtxoBalanceSats(baseUrl: string, address: string): Promise<string | null> {
    try {
      const { data } = await this.axiosInstance.get(`${baseUrl}/address/${address}/utxo`)
      if (!Array.isArray(data)) return null
      let balance = '0'
      for (const utxo of data) {
        // Include unconfirmed so UI matches explorers; spend path still filters confirmed UTXOs.
        balance = BigAdd(balance, String(utxo?.value ?? 0))
      }
      return balance
    } catch (e) {
      console.warn(`[BTC] utxo balance failed (${baseUrl})`, e)
      return null
    }
  }

  static async getBalance(isMainnet: boolean, address: string, toBTC: boolean = true): Promise<string> {
    const bases = [GetNodeApi(isMainnet), GetBlockstreamApi(isMainnet)]
    let sats: string | null = null
    for (const base of bases) {
      sats = await this.fetchEsploraBalanceSats(base, address)
      if (sats != null) break
      sats = await this.fetchEsploraUtxoBalanceSats(base, address)
      if (sats != null) break
    }
    if (sats == null) {
      console.error('[BTC] all balance endpoints failed', address)
      return '0'
    }
    return toBTC ? BigDiv(sats, '100000000') : sats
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

  static async getAddressUtxo(isMainnet: boolean, address: string): Promise<UnspentTransactionOutput[]> {
    const bases = [GetNodeApi(isMainnet), GetBlockstreamApi(isMainnet)]
    let lastError: unknown
    for (const base of bases) {
      try {
        const { data } = await this.axiosInstance.get(`${base}/address/${address}/utxo`)
        // Include unconfirmed so spendable set matches getBalance / explorers.
        const all = this.parseEsploraUtxos(data, false)
        if (all.length) return all
        return this.parseEsploraUtxos(data, true)
      } catch (e) {
        lastError = e
        console.warn(`[BTC] utxo fetch failed (${base})`, e)
      }
    }
    console.error(lastError)
    throw new Error('can not get the utxo of btc')
  }

  static async getRawTransaction(isMainnet: boolean, tx: string): Promise<string> {
    try {
      const url = `${GetBlockstreamApi(isMainnet)}/tx/${tx}/hex`;
      const response = await this.axiosInstance.get(url);

      if (response.data) {
        return response.data;
      }

      throw new Error('can not get the raw tx of btc');
    } catch (e) {
      console.error(e);
      throw new Error('can not get the raw tx of btc');
    }
  }

  static async getCurrentFeeRate(isMainnet: boolean): Promise<BTCFeeRate> {
    const defaults: BTCFeeRate = {
      fastest: 20,
      halfHour: 15,
      hour: 10,
      economy: 5,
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
      console.warn('mempool fee rate unavailable, trying blockstream', e)
    }

    try {
      const url = `${GetBlockstreamApi(isMainnet)}/fee-estimates`
      const response = await this.axiosInstance.get(url)
      const data = response.data || {}
      return {
        fastest: normalize(data['1'] ?? data['2'], defaults.fastest),
        halfHour: normalize(data['3'] ?? data['6'], defaults.halfHour),
        hour: normalize(data['6'] ?? data['12'], defaults.hour),
        economy: normalize(data['144'] ?? data['72'], defaults.economy),
        minimum: normalize(data['504'] ?? data['144'], defaults.minimum),
      }
    } catch (e) {
      console.warn('blockstream fee rate unavailable, using defaults', e)
    }

    return defaults
  }

  static async broadcastTransaction(isMainnet: boolean, data: string): Promise<string> {
    const bases = [GetNodeApi(isMainnet), GetBlockstreamApi(isMainnet)]
    let lastError: unknown
    for (const base of bases) {
      try {
        const response = await this.axiosInstance.post(`${base}/tx`, data, {
          headers: { 'Content-Type': 'text/plain' },
        })
        if (response.data) {
          return typeof response.data === 'string' ? response.data : String(response.data)
        }
      } catch (e) {
        lastError = e
        console.warn(`[BTC] broadcast failed (${base})`, e)
      }
    }
    console.error(lastError)
    const detail =
      lastError && typeof lastError === 'object' && 'response' in lastError
        ? String((lastError as { response?: { data?: unknown } }).response?.data || '')
        : ''
    throw new Error(detail ? `can not broadcast tx of btc: ${detail}` : 'can not broadcast tx of btc')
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
          mapEsploraTxToDetail(address, item, COINS.BTC, (txid) =>
            GetBlockchainTxUrl(isMainnet, txid)
          )
        )
        .filter((row): row is TransactionDetail => row != null)

      return mergeEsploraTxDetails(mapped)
    } catch (e) {
      console.error(e)
      return []
    }
  }

  static async getTransactionDetail(isMainnet: boolean, hash: string, address?: string): Promise<TransactionDetail> {
    try {
      const url = `${GetNodeApi(isMainnet)}/tx/${hash}`;
      const response = await this.axiosInstance.get(url);
      if (response.data) {
        let status = TRANSACTIONSTATUS.PENDING;
        if (response.data.status.confirmed) {
          status = TRANSACTIONSTATUS.SUCCESS;
        }

        let blockTimestamp = 0,
          blockNumber = 0;
        if (response.data.status.confirmed) {
          blockTimestamp = response.data.status.block_time;
          blockNumber = response.data.status.block_height;
        }

        const explorerUrl = GetBlockchainTxUrl(isMainnet, response.data.txid);
        const feeCoin = satsToCoin(response.data.fee);

        if (address) {
          const { type: txType, valueCoin } = summarizeAddressTx(address, response.data);
          return {
            hash: response.data.txid,
            value: valueCoin,
            asset: COINS.BTC,
            fee: feeCoin,
            type: txType,
            status: status,
            blockTimestamp: blockTimestamp,
            blockNumber: blockNumber,
            url: explorerUrl,
          };
        } else {
          return {
            hash: response.data.txid,
            asset: COINS.BTC,
            fee: feeCoin,
            status: status,
            blockTimestamp: blockTimestamp,
            blockNumber: blockNumber,
            url: explorerUrl,
          };
        }
      }

      throw new Error('can not get the transaction of btc');
    } catch (e) {
      console.error(e);
      throw new Error('can not get the transaction of btc');
    }
  }

  static async sendTransaction(isMainnet: boolean, req: SendTransaction): Promise<string> {
    try {
      bitcoin.initEccLib(ecc);

      const ECPair = ECPairFactory(ecc);
      const keyPair = ECPair.fromWIF(this.toWifStaring(isMainnet, req.privateKey), this.getNetwork(isMainnet));

      let script: Buffer = Buffer.from(''),
        redeemScript: Buffer = Buffer.from(''),
        tapInternalKey: Buffer = Buffer.from('');

      switch (req.btcType) {
        case BTCTYPE.NATIVESEGWIT:
          const p2wpkh = bitcoin.payments.p2wpkh({ pubkey: keyPair.publicKey, network: this.getNetwork(isMainnet) });
          script = p2wpkh.output as Buffer;
          break;
        case BTCTYPE.NESTEDSEGWIT:
          const p2 = bitcoin.payments.p2sh({
            redeem: bitcoin.payments.p2wpkh({ m: 2, pubkey: keyPair.publicKey, network: this.getNetwork(isMainnet) }),
            network: this.getNetwork(isMainnet),
          });
          script = p2.output as Buffer;
          redeemScript = p2.redeem?.output as Buffer;
          break;
        case BTCTYPE.TAPROOT:
          tapInternalKey = keyPair.publicKey.subarray(1, 33);
          const p2tr = bitcoin.payments.p2tr({
            internalPubkey: tapInternalKey,
            network: this.getNetwork(isMainnet),
          });
          script = p2tr.output as Buffer;
          break;
        case BTCTYPE.LEGACY:
          break;
        default:
          throw new Error('can not create the transactions of btc');
      }

      const txb = new bitcoin.Psbt({ network: this.getNetwork(isMainnet) });
      txb.setVersion(2);
      txb.setLocktime(0);

      let totalBalance = '0';
      const utxos = await this.getAddressUtxo(isMainnet, req.from);
      if (!utxos.length) {
        throw new Error('No confirmed UTXOs available to spend');
      }

      for (const item of utxos) {
        totalBalance = BigAdd(totalBalance, item.value.toString());
        switch (req.btcType) {
          case BTCTYPE.NATIVESEGWIT:
            txb.addInput({
              hash: item.txid,
              index: item.vout,
              witnessUtxo: {
                script: script,
                value: item.value,
              },
            });
            break;
          case BTCTYPE.NESTEDSEGWIT:
            txb.addInput({
              hash: item.txid,
              index: item.vout,
              witnessUtxo: {
                script: script,
                value: item.value,
              },
              redeemScript: redeemScript,
            });
            break;
          case BTCTYPE.TAPROOT:
            txb.addInput({
              hash: item.txid,
              index: item.vout,
              witnessUtxo: {
                script: script,
                value: item.value,
              },
              tapInternalKey: tapInternalKey,
            });
            break;
          case BTCTYPE.LEGACY: {
            const rawTx = await this.getRawTransaction(isMainnet, item.txid);
            txb.addInput({
              hash: item.txid,
              index: item.vout,
              nonWitnessUtxo: Buffer.from(rawTx, 'hex'),
            });
            break;
          }
          default:
            throw new Error('can not create the transactions of btc');
        }
      }

      const sendBalance = parseInt(ethers.parseUnits(req.value, 8).toString(), 10);
      const feeRateNum = Number(req.feeRate);
      const feeRate =
        Number.isFinite(feeRateNum) && feeRateNum > 0
          ? feeRateNum
          : (await this.getCurrentFeeRate(isMainnet)).fastest;
      const numInputs = utxos.length;
      const numOutputs = 2;
      const size = this.estimateVirtualSize(numInputs, numOutputs);
      const feeBalance = BigMul(size.toString(), String(feeRate));

      const remainValue = BigSub(BigSub(totalBalance, String(sendBalance)), feeBalance);
      if (BigLt(remainValue, '0')) {
        throw new Error(
          `Insufficient confirmed balance: need ${sendBalance} + ${feeBalance} sats, have ${totalBalance} sats`
        );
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

      switch (req.btcType) {
        case BTCTYPE.TAPROOT: {
          const tweakedKeyPair = keyPair.tweak(bitcoin.crypto.taggedHash('TapTweak', tapInternalKey));

          for (let i = 0; i < utxos.length; i++) {
            txb.signInput(i, tweakedKeyPair, [bitcoin.Transaction.SIGHASH_DEFAULT]);
          }

          break;
        }
        default:
          txb.signAllInputs(keyPair);
      }

      txb.finalizeAllInputs();

      const tx = txb.extractTransaction();
      const txid = await this.broadcastTransaction(isMainnet, tx.toHex());
      return txid;
    } catch (e) {
      console.error(e);
      if (e instanceof Error && e.message && !e.message.startsWith('can not send')) {
        throw e;
      }
      throw new Error('can not send the transactions of btc');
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
