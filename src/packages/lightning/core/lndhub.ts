import axios from 'axios';
import { LIGHTNINGNAME } from '@/packages/constants/blockchain/lightning';
import { createHash } from 'crypto';
import { SatoshisToBtc } from '@/utils/number';

type ParsedServer = {
  baseUrl: string;
  login: string;
  password: string;
};

// https://github.com/BlueWallet/LndHub/blob/master/doc/Send-requirements.md
export class LNDHUB {
  static lightningName = LIGHTNINGNAME.LNDHUB;

  static axiosInstance = axios.create({
    timeout: 50000,
    maxRedirects: 0, // prevent redirect-based SSRF after DNS allowlist checks
  });

  static accessTokenMaxAge = 7200000;
  static refreshTokenMaxAge = 604800000;

  static parseServer(server: string): ParsedServer {
    if (!server) {
      return { baseUrl: '', login: '', password: '' };
    }

    const input = server.trim();

    // lndhub://login:password@https://host
    if (input.toLowerCase().startsWith('lndhub://')) {
      const rest = input.slice('lndhub://'.length);
      const at = rest.lastIndexOf('@');
      if (at <= 0) {
        return { baseUrl: '', login: '', password: '' };
      }
      const [login = '', password = ''] = rest.slice(0, at).split(':');
      let baseUrl = rest.slice(at + 1);
      if (baseUrl.slice(-1) === '/') {
        baseUrl = baseUrl.slice(0, -1);
      }
      return { baseUrl, login, password };
    }

    // https://login:password@host (type=lndhub;server=...)
    try {
      const url = new URL(input);
      const login = decodeURIComponent(url.username || '');
      const password = decodeURIComponent(url.password || '');
      url.username = '';
      url.password = '';
      let baseUrl = `${url.protocol}//${url.host}${url.pathname}`.replace(/\/$/, '');
      if (url.search) baseUrl += url.search;
      return { baseUrl, login, password };
    } catch {
      return { baseUrl: '', login: '', password: '' };
    }
  }

  /** Normalize a raw BlueWallet lndhub:// URL into a type= connection string. */
  static normalizeConnectionText(text: string): string {
    const raw = String(text || '').trim();
    if (!raw.toLowerCase().startsWith('lndhub://')) {
      return raw;
    }
    const { baseUrl, login, password } = this.parseServer(raw);
    if (!baseUrl || !login) {
      return raw;
    }
    return `type=lndhub;server=lndhub://${login}:${password}@${baseUrl}`;
  }

  static async authorize(baseUrl: string, login: string, password: string): Promise<[boolean, any?]> {
    try {
      const response: any = await this.axiosInstance.post(`${baseUrl}/auth?type=auth`, {
        login,
        password,
      });
      if (response.status === 200 && response.data) {
        const accessToken = response.data.access_token;
        const refreshToken = response.data.refresh_token;
        return [
          true,
          {
            accessToken: accessToken,
            refreshToken: refreshToken,
          },
        ];
      }
      return [false];
    } catch (e) {
      console.error(e);
      return [false];
    }
  }

  static async testConnection(server: string): Promise<[boolean, any?]> {
    try {
      const { baseUrl, login, password } = this.parseServer(server);
      if (baseUrl && login && password) {
        return await this.authorize(baseUrl, login, password);
      }
      return [false];
    } catch (e) {
      console.error(e);
      return [false];
    }
  }

  static async payInvoice(server: string, invoice: string, accessToken?: string): Promise<boolean> {
    try {
      if (!accessToken || !invoice) {
        return false;
      }
      const { baseUrl, login, password } = this.parseServer(server);
      const response: any = await this.axiosInstance.post(
        `${baseUrl}/payinvoice`,
        { invoice },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );
      if (response.status === 200 && response.data) {

        let preimage = '';
        if (response.data.payment_preimage) {
          if (typeof response.data.payment_preimage === 'string') {
            preimage = response.data.payment_preimage;
          } else if (
            typeof response.data.payment_preimage === 'object' &&
            response.data.payment_preimage.type === 'Buffer'
          ) {
            preimage = Buffer.from(response.data.payment_preimage.data, 'hex').toString('hex');
          }
          if (preimage) {
            // const paymentHash = createHash('sha256').update(Buffer.from(preimage, 'hex')).digest('hex');
            // Optionally use paymentHash for validation
          }
        }
        return true;
      }
      return false;
    } catch (e) {
      console.error(e);
      return false;
    }
  }

  static async addInvoice(
    server: string,
    amount: number,
    description?: string,
    descriptionHash?: string,
    accessToken?: string,
  ): Promise<{ paymentRequest: string; externalId?: string }> {
    try {
      if (!accessToken || !amount) {
        return { paymentRequest: '' };
      }
      // amount is millisatoshis from the LIGHTNING facade; LNDHUB expects satoshis.
      const amountSats = Math.max(1, Math.floor(amount / 1000));
      const { baseUrl } = this.parseServer(server);
      const response: any = await this.axiosInstance.post(
        `${baseUrl}/addinvoice`,
        {
          amt: amountSats.toString(),
          description_hash: descriptionHash ? descriptionHash : undefined,
          memo: description ? description : undefined,
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );
      if (response.status === 200 && response.data) {
        return {
          paymentRequest: String(response.data.payment_request || ''),
          externalId: response.data.r_hash || response.data.payment_hash
            ? String(response.data.r_hash || response.data.payment_hash)
            : undefined,
        };
      }
      return { paymentRequest: '' };
    } catch (e) {
      console.error(e);
      return { paymentRequest: '' };
    }
  }

  static async getInvoiceStatus(server: string, paymentHash: string, accessToken?: string): Promise<boolean> {
    try {
      if (!accessToken || !paymentHash) {
        return false;
      }
      const { baseUrl, login, password } = this.parseServer(server);
      const response: any = await this.axiosInstance.get(`${baseUrl}/checkpayment/${paymentHash}`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (response.status === 200 && response.data) {
        return response.data.paid ? true : false;
      }
      return false;
    } catch (e) {
      console.error(e);
      return false;
    }
  }

  static async getBalance(server: string, accessToken?: string): Promise<number> {
    try {
      if (!accessToken) {
        return 0;
      }
      const { baseUrl, login, password } = this.parseServer(server);
      const response: any = await this.axiosInstance.get(`${baseUrl}/balance`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (response.status === 200 && response.data) {
        return SatoshisToBtc(response.data.BTC.AvailableBalance);
      }
      return 0;
    } catch (e) {
      console.error(e);
      return 0;
    }
  }

  static async openChannel(remoteId: string, localAmt: number, pushAmt: number, makePrivate: boolean): Promise<any> {
    throw new Error('Not supported by this LN service.');
  }
}
