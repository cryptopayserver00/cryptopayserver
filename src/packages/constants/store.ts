import { COINS } from './blockchain';

export const CURRENCY = [
  'USD', // 美元
  'AED', // 阿联酋迪拉姆
  'ARS', // 阿根廷比索
  'AUD', // 澳大利亚元
  'BDT', // 孟加拉塔卡
  'BHD', // 巴林第纳尔
  'BMD', // 百慕大元
  'BRL', // 巴西雷亚尔
  'CAD', // 加拿大元
  'CHF', // 瑞士法郎
  'CLP', // 智利比索
  'CNY', // 人民币
  'CZK', // 捷克克朗
  'DKK', // 丹麦克朗
  'EUR', // 欧元
  'GBP', // 英镑
  'GEL', // 格鲁吉亚拉里
  'HKD', // 港元
  'HUF', // 匈牙利福林
  'IDR', // 印尼卢比
  'ILS', // 以色列新谢克尔
  'INR', // 印度卢比
  'JPY', // 日元
  'KRW', // 韩元
  'KWD', // 科威特第纳尔
  'LKR', // 斯里兰卡卢比
  'MMK', // 缅甸元
  'MXN', // 墨西哥比索
  'MYR', // 马来西亚林吉特
  'NGN', // 尼日利亚奈拉
  'NOK', // 挪威克朗
  'NZD', // 新西兰元
  'PHP', // 菲律宾比索
  'PKR', // 巴基斯坦卢比
  'PLN', // 波兰兹罗提
  'RUB', // 俄罗斯卢布
  'SAR', // 沙特里亚尔
  'SEK', // 瑞典克朗
  'SGD', // 新加坡元
  'THB', // 泰铢
  'TRY', // 土耳其里拉
  'TWD', // 新台币
  'UAH', // 乌克兰赫夫尼亚
  'VEF', // 委内瑞拉玻利瓦尔
  'VND', // 越南盾
  'ZAR', // 南非兰特
  'XDR', // 特别提款权
];

export const CURRENCY_SYMBOLS: { [key: string]: string } = {
  USD: '$', // 美元
  AED: 'د.إ', // 阿联酋迪拉姆
  ARS: '$', // 阿根廷比索
  AUD: '$', // 澳大利亚元
  BDT: '৳', // 孟加拉塔卡
  BHD: '.د.ب', // 巴林第纳尔
  BMD: '$', // 百慕大元
  BRL: 'R$', // 巴西雷亚尔
  CAD: '$', // 加拿大元
  CHF: 'CHF', // 瑞士法郎
  CLP: '$', // 智利比索
  CNY: '¥', // 人民币
  CZK: 'Kč', // 捷克克朗
  DKK: 'kr', // 丹麦克朗
  EUR: '€', // 欧元
  GBP: '£', // 英镑
  GEL: '₾', // 格鲁吉亚拉里
  HKD: '$', // 港元
  HUF: 'Ft', // 匈牙利福林
  IDR: 'Rp', // 印尼卢比
  ILS: '₪', // 以色列新谢克尔
  INR: '₹', // 印度卢比
  JPY: '¥', // 日元
  KRW: '₩', // 韩元
  KWD: 'د.ك', // 科威特第纳尔
  LKR: '₨', // 斯里兰卡卢比
  MMK: 'Ks', // 缅甸元
  MXN: '$', // 墨西哥比索
  MYR: 'RM', // 马来西亚林吉特
  NGN: '₦', // 尼日利亚奈拉
  NOK: 'kr', // 挪威克朗
  NZD: '$', // 新西兰元
  PHP: '₱', // 菲律宾比索
  PKR: '₨', // 巴基斯坦卢比
  PLN: 'zł', // 波兰兹罗提
  RUB: '₽', // 俄罗斯卢布
  SAR: 'ر.س', // 沙特里亚尔
  SEK: 'kr', // 瑞典克朗
  SGD: '$', // 新加坡元
  THB: '฿', // 泰铢
  TRY: '₺', // 土耳其里拉
  TWD: 'NT$', // 新台币
  UAH: '₴', // 乌克兰赫夫尼亚
  VEF: 'Bs.S', // 委内瑞拉玻利瓦尔
  VND: '₫', // 越南盾
  ZAR: 'R', // 南非兰特
  XDR: 'XDR', // 特别提款权
};

/** Store Preferred Price Source options (node: CoinGecko → Binance → CoinCap failover). */
export const PRICE_RESOURCE = ['CoinGecko', 'Binance', 'CoinCap'] as const
export type PriceResource = (typeof PRICE_RESOURCE)[number]

/** Map UI / legacy labels to node `source` query values. */
export function normalizePriceSource(source?: string | null): string {
  const s = String(source || '')
    .trim()
    .toLowerCase()
  switch (s) {
    case 'coingecko':
    case 'coin gecko':
    case 'gecko':
      return 'coingecko'
    case 'binance':
      return 'binance'
    case 'coincap':
    case 'coin cap':
    case 'coin-cap':
      return 'coincap'
    case 'kraken':
      // Legacy option; never wired — treat as CoinGecko.
      return 'coingecko'
    default:
      return ''
  }
}

export function isValidPriceResource(source?: string | null): boolean {
  if (!source) return false
  if ((PRICE_RESOURCE as readonly string[]).includes(source)) return true
  // Accept legacy Kraken so existing stores can still load/save until user switches.
  return source === 'Kraken'
}

export const PAID_STATUS = {
  PAID: 'PAID',
  UNPAID: 'UNPAID',
};

export const ORDER_STATUS = {
  AllStatus: 'All Status',
  Settled: 'Settled',
  Processing: 'Processing',
  Expired: 'Expired',
  Invalid: 'Invalid',
};

/** How an invoice deposit address is produced. */
export const DEPOSIT_MODE = {
  Fixed: 'fixed',
  Create2: 'create2',
} as const;

/** Application-level escrow lifecycle (orthogonal to order_status). */
export const ESCROW_STATUS = {
  None: 'none',
  Held: 'held',
  Released: 'released',
  Refunded: 'refunded',
} as const;

export const INVOICE_SOURCE_TYPE = {
  Invoice: 'Invoice',
  PaymentRequest: 'Payment Request',
  PullPayment: 'PullPayment',
  Payout: 'Payout',
  Sales: 'Sales',
  Wallets: 'Wallets',
};

export const PAYOUT_SOURCE_TYPE = {
  PullPayment: 'PullPayment',
  EscrowPlatform: 'EscrowPlatform',
  EscrowBeneficiary: 'EscrowBeneficiary',
  EscrowRefund: 'EscrowRefund',
};

export const PAYMENT_REQUEST_STATUS = {
  AllStatus: 'All Status',
  Pending: 'Pending',
  Settled: 'Settled',
  Expired: 'Expired',
  Archived: 'Archived',
};

export const PULL_PAYMENT_STATUS = {
  Active: 'Active',
  Expired: 'Expired',
  Settled: 'Settled',
  Archived: 'Archived',
  Future: 'Future',
};

export const PAYOUT_STATUS = {
  AwaitingApproval: 'Awaiting Approval',
  AwaitingPayment: 'Awaiting Payment',
  InProgress: 'In Progress',
  Completed: 'Completed',
  Cancelled: 'Cancelled',
};

/** How approved payouts are executed on-chain. */
export const PAYOUT_MODE = {
  Eoa: 'eoa',
  Multisig: 'multisig',
} as const;

export const PAYOUT_PROPOSAL_STATUS = {
  PendingSignatures: 'PendingSignatures',
  Ready: 'Ready',
  Broadcast: 'Broadcast',
  Failed: 'Failed',
  Cancelled: 'Cancelled',
} as const;

export const ORDER_TIME = {
  AllTime: 'All Time',
  Last24Hours: 'Last 24 hours',
  Last3Days: 'Last 3 days',
  Last7Days: 'Last 7 days',
};

export const REPORT_STATUS = {
  All: 'All',
  Invoice: 'Invoice',
  PaymentRequest: 'Payment Request',
  PullPayment: 'PullPayment',
  Payout: 'Payout',
  Sales: 'Sales',
  Wallets: 'Wallets',
};

export const COINGECKO_IDS: { [key in COINS]: string } = {
  [COINS.BTC]: 'bitcoin',
  [COINS.BTC_LN]: 'bitcoin',
  [COINS.ETH]: 'ethereum',
  [COINS.USDT]: 'tether',
  [COINS.BNB]: 'binancecoin',
  [COINS.SOL]: 'solana',
  [COINS.USDC]: 'usd-coin',
  [COINS.XRP]: 'ripple',
  [COINS.TON]: 'the-open-network',
  [COINS.DOGE]: 'dogecoin',
  [COINS.ADA]: 'cardano',
  [COINS.TRX]: 'tron',
  [COINS.AVAX]: 'avalanche-2',
  [COINS.SHIB]: 'shiba-inu',
  [COINS.DOT]: 'polkadot',
  [COINS.LINK]: 'chainlink',
  [COINS.BCH]: 'bitcoin-cash',
  [COINS.DAI]: 'dai',
  [COINS.LTC]: 'litecoin',
  [COINS.POL]: 'matic-network',
  [COINS.UNI]: 'uniswap',
  [COINS.PEPE]: 'pepe',
  [COINS.FIL]: 'filecoin',
  [COINS.ARB]: 'arbitrum',
  [COINS.OP]: 'optimism',
  [COINS.FDUSD]: 'first-digital-usd',
  [COINS.WIF]: 'dogwifcoin',
  [COINS.NOT]: 'notcoin',
  [COINS.BONK]: 'bonk',
  [COINS.AAVE]: 'aave',
  [COINS.BGB]: 'bitget-token',
  [COINS.FLOKI]: 'floki',
  [COINS.JUP]: 'jupiter',
  [COINS.CORE]: 'coredao',
  [COINS.ENS]: 'ethereum-name-service',
  [COINS.W]: 'wormhole',
  [COINS.CRV]: 'curve-dao-token',
  [COINS.MEW]: 'meow',
  [COINS.ETHFI]: 'ether-fi',
  [COINS.BUSD]: 'binance-usd',
  [COINS.WBTC]: 'wrapped-bitcoin',
  [COINS.WETH]: 'weth',
  [COINS.WSOL]: 'wrapped-solana',
  [COINS.SAND]: 'the-sandbox',
  [COINS.CRO]: 'crypto-com-chain',
};

type Language = {
  code: string;
  name: string;
};

export const LANGUAGES: Language[] = [
  { code: 'en', name: 'English' },
  { code: 'zh', name: '中文' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'pt', name: 'Português' },
  { code: 'ru', name: 'Русский' },
  { code: 'hi', name: 'हिन्दी' },
];

/** ISO codes that have locale packs under `public/locales`. */
export const LANGUAGE_CODES = LANGUAGES.map((item) => item.code) as readonly string[]

/** Older checkout / UI values stored the English display name. */
const LEGACY_LANGUAGE_NAMES: Record<string, string> = {
  English: 'en',
  Chinese: 'zh',
  Japanese: 'ja',
  Korean: 'ko',
  Spanish: 'es',
  French: 'fr',
  Portuguese: 'pt',
  Russian: 'ru',
  Hindi: 'hi',
}

/** Normalize a stored code or legacy name to a supported language code. */
export function resolveLanguageCode(value: string | null | undefined): string {
  const raw = String(value || '').trim()
  if (!raw) return 'en'
  if ((LANGUAGE_CODES as readonly string[]).includes(raw)) return raw
  const byName = LANGUAGES.find((item) => item.name === raw)
  if (byName) return byName.code
  const legacy = LEGACY_LANGUAGE_NAMES[raw]
  if (legacy) return legacy
  const base = raw.split(/[-_]/)[0]?.toLowerCase()
  if (base && (LANGUAGE_CODES as readonly string[]).includes(base)) return base
  return 'en'
}

export function languageDisplayName(codeOrName: string | null | undefined): string {
  const code = resolveLanguageCode(codeOrName)
  return LANGUAGES.find((item) => item.code === code)?.name || 'English'
}

export type APIKEYPERMISSION = {
  id: number;
  title: string;
  tag: string;
  description: string;
  status?: boolean;
};

export const APIKEYPERMISSIONS: APIKEYPERMISSION[] = [
  {
    id: 1,
    title: 'View invoices',
    tag: 'cryptopay.store.canviewinvoices',
    description: 'Allows viewing invoices on the selected stores.',
  },
  {
    id: 2,
    title: 'Create an invoice',
    tag: 'cryptopay.store.cancreateinvoice',
    description: 'Allows creating new invoices.',
  },
  {
    id: 3,
    title: 'Modify invoices',
    tag: 'cryptopay.store.canmodifyinvoices',
    description: 'Allows viewing and modifying invoices.',
  },
  {
    id: 4,
    title: 'Modify stores webhooks',
    tag: 'cryptopay.store.webhooks.canmodifywebhooks',
    description: 'Allows modifying the webhooks of all your stores.',
  },
  {
    id: 5,
    title: 'Modify your stores',
    tag: 'cryptopay.store.canmodifystoresettings',
    description: 'Allows managing invoices on all your stores and modify their settings.',
  },
  {
    id: 6,
    title: 'View your stores',
    tag: 'cryptopay.store.canviewstoresettings',
    description: 'Allows viewing stores settings.',
  },
  {
    id: 7,
    title: 'View your reports',
    tag: 'cryptopay.store.canviewreports',
    description: 'Allows viewing reports.',
  },
  {
    id: 8,
    title: 'View your payment requests',
    tag: 'cryptopay.store.canviewpaymentrequests',
    description: 'Allows viewing payment requests.',
  },

  {
    id: 9,
    title: 'Modify your payment requests',
    tag: 'cryptopay.store.canmodifypaymentrequests',
    description: 'Allows viewing, modifying, deleting and creating new payment requests on all your stores.',
  },
  {
    id: 10,
    title: 'Manage your profile',
    tag: 'cryptopay.user.canmodifyprofile',
    description: 'Allows viewing and modifying your user profile.',
  },
  {
    id: 11,
    title: 'View your profile',
    tag: 'cryptopay.store.canviewinvoices',
    description: 'Allows viewing invoices on the selected stores.',
  },
  {
    id: 12,
    title: 'View invoices',
    tag: 'cryptopay.user.canviewprofile',
    description: 'Allows viewing your user profile.',
  },
  {
    id: 13,
    title: 'Delete user',
    tag: 'cryptopay.user.candeleteuser',
    description:
      'Allows deleting the user to whom it is assigned. Admin users can delete any user without this permission.',
  },
  {
    id: 14,
    title: 'Manage your notifications',
    tag: 'cryptopay.user.canmanagenotificationsforuser',
    description: 'Allows viewing and modifying your user notifications.',
  },
  {
    id: 15,
    title: 'View your notifications',
    tag: 'cryptopay.user.canviewnotificationsforuser',
    description: 'Allows viewing your user notifications.',
  },
  {
    id: 16,
    title: 'Unrestricted access',
    tag: 'unrestricted',
    description: 'Grants unrestricted access to your account.',
  },
  {
    id: 17,
    title: 'Manage your pull payments',
    tag: 'cryptopay.store.canmanagepullpayments',
    description: 'Allows viewing, modifying, deleting and creating pull payments on all your stores.',
  },
  {
    id: 18,
    title: 'Archive your pull payments',
    tag: 'cryptopay.store.canarchivepullpayments',
    description: 'Allows deleting pull payments on all your stores.',
  },
  {
    id: 19,
    title: 'Create pull payments',
    tag: 'cryptopay.store.cancreatepullpayments',
    description: 'Allows creating pull payments on all your stores.',
  },
  {
    id: 20,
    title: 'View your pull payments',
    tag: 'cryptopay.store.canviewpullpayments',
    description: 'Allows viewing pull payments on all your stores.',
  },
  {
    id: 21,
    title: 'Create non-approved pull payments',
    tag: 'cryptopay.store.cancreatenonapprovedpullpayments',
    description: 'Allows creating pull payments without automatic approval on all your stores.',
  },
  {
    id: 22,
    title: 'Manage payouts',
    tag: 'cryptopay.store.canmanagepayouts',
    description: 'Allows managing payouts on all your stores.',
  },
  {
    id: 23,
    title: 'View payouts',
    tag: 'cryptopay.store.canviewpayouts',
    description: 'Allows viewing payouts on all your stores.',
  },
];

export const REQUEST_CUSTOMER_DATA = [
  'Do not request any information',
  'Request email address only',
  'Request shipping address',
];

export const WALLET = ['Binance', 'Coinbase', 'OKX', 'Other'];

export const FILE_TYPE = {
  Image: 'Image',
  Document: 'Document',
  Audio: 'Audio',
  Video: 'Video',
  Compressed: 'Compressed',
  Dev: 'Dev',
  Other: 'Other',
};

export const USER_ROLE = {
  Owner: 'Owner',
  Manager: 'Manager',
  Employee: 'Employee',
  Guest: 'Guest',
};

export const DEFAULT_USER_ROLE_PERMISSIONS = {
  Owner: '1,2,3,4,5,6,7',
  Manager: '2,3,4,5,6,7',
  Employee: '3,4,6,7',
  Guest: '4',
};

export type ROLEPERMISSION = {
  id: number;
  title: string;
  tag: string;
  description: string;
  status?: boolean;
};

export const ROLEPERMISSIONS: ROLEPERMISSION[] = [
  {
    id: 1,
    title: 'Modify your stores',
    tag: '',
    description: 'Allows managing invoices on all your stores and modify their settings.',
    status: false,
  },
  {
    id: 2,
    title: 'Manage your pull payments',
    tag: '',
    description: 'Allows viewing, modifying, deleting and creating pull payments on all your stores.',
    status: false,
  },
  {
    id: 3,
    title: 'Modify invoices',
    tag: '',
    description: 'Allows viewing and modifying invoices.',
    status: false,
  },
  {
    id: 4,
    title: 'View your stores',
    tag: '',
    description: 'Allows viewing stores settings.',
    status: false,
  },
  {
    id: 5,
    title: 'Modify stores webhooks',
    tag: '',
    description: 'Allows modifying the webhooks of all your stores.',
    status: false,
  },
  {
    id: 6,
    title: 'Modify your payment requests',
    tag: '',
    description: 'Allows viewing, modifying, deleting and creating new payment requests on all your stores.',
    status: false,
  },
  {
    id: 7,
    title: 'Manage payouts',
    tag: '',
    description: 'Allows managing payouts on all your stores.',
    status: false,
  },
];

export type EMAIL_RULE_TIGGER_DATA = {
  id: number;
  title: string;
};

/** Stable IDs for `email_rule_settings.trigger` (must match EMAIL_RULE_TIGGER_DATAS). */
export const EMAIL_RULE_TRIGGER = {
  INVOICE_INVALID: 1,
  INVOICE_CREATED: 2,
  INVOICE_EXPIRED: 3,
  INVOICE_PROCESSING: 4,
  INVOICE_SETTLED: 5,
  INVOICE_PAYMENT_SETTLED: 6,
  INVOICE_RECEIVED_PAYMENT: 7,
  PAYMENT_REQUEST_ARCHIVED: 8,
  PAYMENT_REQUEST_CREATED: 9,
  PAYMENT_REQUEST_STATUS_CHANGED: 10,
  PAYMENT_REQUEST_UPDATED: 11,
  PAYOUT_APPROVED: 12,
  PAYOUT_CREATED: 13,
  PAYOUT_UPDATED: 14,
  PENDING_TX_BROADCAST: 15,
  PENDING_TX_CANCELLED: 16,
  PENDING_TX_CREATED: 17,
  PENDING_TX_SIGNATURE: 18,
  ESCROW_HELD: 19,
  ESCROW_RELEASED: 20,
  ESCROW_REFUNDED: 21,
} as const;

export type EmailRuleTriggerId =
  (typeof EMAIL_RULE_TRIGGER)[keyof typeof EMAIL_RULE_TRIGGER];

export const EMAIL_RULE_TIGGER_DATAS: EMAIL_RULE_TIGGER_DATA[] = [
  { id: EMAIL_RULE_TRIGGER.INVOICE_INVALID, title: 'Invoice - Became Invalid' },
  { id: EMAIL_RULE_TRIGGER.INVOICE_CREATED, title: 'Invoice - Created' },
  { id: EMAIL_RULE_TRIGGER.INVOICE_EXPIRED, title: 'Invoice - Expired' },
  { id: EMAIL_RULE_TRIGGER.INVOICE_PROCESSING, title: 'Invoice - Is Processing' },
  { id: EMAIL_RULE_TRIGGER.INVOICE_SETTLED, title: 'Invoice - Is Settled' },
  { id: EMAIL_RULE_TRIGGER.INVOICE_PAYMENT_SETTLED, title: 'Invoice - Payment Settled' },
  { id: EMAIL_RULE_TRIGGER.INVOICE_RECEIVED_PAYMENT, title: 'Invoice - Received Payment' },
  { id: EMAIL_RULE_TRIGGER.PAYMENT_REQUEST_ARCHIVED, title: 'Payment Request - Archived' },
  { id: EMAIL_RULE_TRIGGER.PAYMENT_REQUEST_CREATED, title: 'Payment Request - Created' },
  {
    id: EMAIL_RULE_TRIGGER.PAYMENT_REQUEST_STATUS_CHANGED,
    title: 'Payment Request - Status Changed',
  },
  { id: EMAIL_RULE_TRIGGER.PAYMENT_REQUEST_UPDATED, title: 'Payment Request - Updated' },
  { id: EMAIL_RULE_TRIGGER.PAYOUT_APPROVED, title: 'Payout - Approved' },
  { id: EMAIL_RULE_TRIGGER.PAYOUT_CREATED, title: 'Payout - Created' },
  { id: EMAIL_RULE_TRIGGER.PAYOUT_UPDATED, title: 'Payout - Updated' },
  { id: EMAIL_RULE_TRIGGER.PENDING_TX_BROADCAST, title: 'Pending Transaction - Broadcast' },
  { id: EMAIL_RULE_TRIGGER.PENDING_TX_CANCELLED, title: 'Pending Transaction - Cancelled' },
  { id: EMAIL_RULE_TRIGGER.PENDING_TX_CREATED, title: 'Pending Transaction - Created' },
  {
    id: EMAIL_RULE_TRIGGER.PENDING_TX_SIGNATURE,
    title: 'Pending Transaction - Signature Collected',
  },
  { id: EMAIL_RULE_TRIGGER.ESCROW_HELD, title: 'Escrow - Held' },
  { id: EMAIL_RULE_TRIGGER.ESCROW_RELEASED, title: 'Escrow - Released' },
  { id: EMAIL_RULE_TRIGGER.ESCROW_REFUNDED, title: 'Escrow - Refunded' },
];

export type TAB_DATA = {
  id: number;
  title: string;
  tabId: string;
};

export const SETTING_TAB_DATAS: TAB_DATA[] = [
  {
    id: 0,
    title: 'General',
    tabId: 'general',
  },
  {
    id: 1,
    title: 'Rates',
    tabId: 'rates',
  },
  {
    id: 2,
    title: 'Checkout',
    tabId: 'checkoutappearance',
  },
  {
    id: 3,
    title: 'Access tokens',
    tabId: 'accesstokens',
  },
  {
    id: 4,
    title: 'Users',
    tabId: 'users',
  },
  {
    id: 5,
    title: 'Roles',
    tabId: 'roles',
  },
  {
    id: 6,
    title: 'Webhooks',
    tabId: 'webhooks',
  },
  {
    id: 7,
    title: 'Payouts',
    tabId: 'payoutprocessors',
  },
  {
    id: 8,
    title: 'Emails',
    tabId: 'emails',
  },
  {
    id: 9,
    title: 'Forms',
    tabId: 'forms',
  },
  {
    id: 10,
    title: 'Escrow',
    tabId: 'escrow',
  },
  {
    id: 11,
    title: 'Audit log',
    tabId: 'auditlog',
  },
  {
    id: 12,
    title: 'AI assistant',
    tabId: 'ai',
  },
];

/** Grouped nav for Settings sidebar (ids match SETTING_TAB_DATAS). */
export const SETTING_TAB_GROUPS: { label: string; tabIds: number[] }[] = [
  { label: 'Store', tabIds: [0, 1, 2, 9] },
  { label: 'Team & access', tabIds: [3, 4, 5, 11] },
  { label: 'Payments', tabIds: [7, 10] },
  { label: 'Notifications', tabIds: [6, 8] },
  { label: 'Assistant', tabIds: [12] },
];

export const ACCOUNT_TAB_DATAS: TAB_DATA[] = [
  {
    id: 0,
    title: 'Profile',
    tabId: 'account',
  },
  {
    id: 1,
    title: 'Password',
    tabId: 'password',
  },
  {
    id: 2,
    title: 'Two-factor',
    tabId: 'tfauthentication',
  },
  {
    id: 3,
    title: 'API keys',
    tabId: 'apikeys',
  },
  {
    id: 4,
    title: 'Notifications',
    tabId: 'notifications',
  },
  {
    id: 5,
    title: 'Login codes',
    tabId: 'logincodes',
  },
];

/** Grouped nav for Account sidebar (ids match ACCOUNT_TAB_DATAS). */
export const ACCOUNT_TAB_GROUPS: { label: string; tabIds: number[] }[] = [
  { label: 'Profile', tabIds: [0] },
  { label: 'Security', tabIds: [1, 2, 5] },
  { label: 'Developer', tabIds: [3] },
  { label: 'Preferences', tabIds: [4] },
];

export const STORE_STAT_TIME_TYPE = {
  WEEK: 'WEEK',
  MONTH: 'MONTH',
  YEAR: 'YEAR',
};

export const STORE_STAT_ITEM_TYPE = {
  DEAL_AMOUNT: 'DEAL_AMOUNT',
  TRANSACTION_VOLUME: 'TRANSACTION VOLUME',
};
