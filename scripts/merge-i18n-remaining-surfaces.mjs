#!/usr/bin/env node
/**
 * Remaining visible surfaces i18n (public plugins, coin select cards, wallet asset panels, etc.)
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const localesDir = path.join(__dirname, '../public/locales')

const bundle = {
  public: {
    plugins: {
      crowdfund: {
        invalidLink: 'Invalid crowdfund link',
        notFound: 'Not found',
        loadingCampaign: 'Loading campaign…',
        defaultTitle: 'Crowdfund',
        raised: 'Raised {{amount}} {{currency}}',
        goal: 'Goal {{amount}} {{currency}}',
        percentFunded: '{{progress}}% funded',
        contributionAmount: 'Contribution amount',
        emailOptional: 'Email (optional)',
        emailPlaceholder: 'you@example.com',
        unableCreateInvoice: 'Unable to create invoice',
        creatingInvoice: 'Creating invoice…',
        contribute: 'Contribute',
      },
      payButton: {
        invalidLink: 'Invalid pay button link',
        loading: 'Loading…',
        title: 'Pay with crypto',
        emailOptional: 'Email (optional)',
        emailPlaceholder: 'you@example.com',
        unableCreateInvoice: 'Unable to create invoice',
        creatingInvoice: 'Creating invoice…',
        continueCheckout: 'Continue to checkout',
      },
      pointOfSale: {
        invalidLink: 'Invalid point of sale link',
        loading: 'Loading…',
        title: 'Point of Sale',
        amount: 'Amount',
        unableCreateInvoice: 'Unable to create invoice',
        creatingInvoice: 'Creating invoice…',
        charge: 'Charge',
      },
    },
  },
  coinSelect: {
    searchPlaceholder: 'Search chain or coin…',
    noChainsMatch: 'No chains match “{{query}}”.',
    thirdPartyFaucets: 'Third-party faucets',
    native: 'Native',
    token: 'Token',
    selectChainAndCrypto: 'Select Chain and Crypto',
  },
  wallets: {
    assets: {
      defi: {
        title: 'DeFi',
        subtitle:
          'Registered receipt-token positions on {{chainName}} (liquid staking, lending, …).',
        scanning: 'Scanning DeFi positions…',
        notSupported: 'Not supported on this network',
        emptyTitle: 'No DeFi positions found',
        emptyDesc: 'No registered receipt-token balances for this address.',
        loadFailed: 'Could not load DeFi positions',
        protocol: 'Protocol',
        position: 'Position',
        category: 'Category',
        balance: 'Balance',
        openToken: 'Open token',
        categories: {
          liquid_staking: 'Liquid staking',
          lending: 'Lending',
          lp: 'LP',
          yield: 'Yield',
        },
      },
      nfts: {
        title: 'NFTs',
        subtitle: 'Indexed holdings on {{chainName}}{{indexerSuffix}}.',
        viaIndexer: ' · via {{indexer}}',
        scanning: 'Scanning NFT inventory…',
        notSupported: 'Not supported on this network',
        emptyTitle: 'No NFTs found',
        emptyDesc: 'This address has no indexed NFT holdings.',
        loadFailed: 'Could not load NFTs',
        contract: 'Contract',
      },
      spendingCaps: {
        title: 'Spending Caps',
        subtitle:
          'Active ERC-20 allowances for this wallet on {{chainName}}. Revoke unused approvals to reduce risk.',
        scanning: 'Scanning allowances…',
        notSupported: 'Not supported on this network',
        emptyTitle: 'No active spending caps',
        emptyDesc:
          'No non-zero allowances found for configured tokens against known or recent spenders.',
        loadFailed: 'Could not load spending caps',
        token: 'Token',
        spender: 'Spender',
        risk: 'Risk',
        allowance: 'Allowance',
        actions: 'Actions',
        unlimited: 'Unlimited',
        revoke: 'Revoke',
        revoking: 'Revoking…',
        promptRevokePassword: 'Enter your account password to revoke this allowance',
        walletPasswordRequired: 'Wallet password required',
        revokeSubmitted: 'Revoke submitted: {{hash}}…',
        revokeFailed: 'Revoke failed',
        riskLevel: {
          high: 'High',
          medium: 'Medium',
          low: 'Low',
          unknown: 'Unknown',
        },
      },
    },
    transactionsPanel: {
      checkTransactions: 'Check transactions',
      title: 'Transactions',
      countRecords: '{{count}} on-chain record',
      countRecords_plural: '{{count}} on-chain records',
      noRecords: 'No on-chain records for this address',
      emptyTitle: 'There are no transactions yet',
      emptyDesc: 'Incoming and outgoing transfers for this address will show up here.',
    },
    transactionsTab: {
      hash: 'Hash',
      value: 'Value',
      asset: 'Asset',
      type: 'Type',
      blockTimestamp: 'Block Timestamp',
      status: 'Status',
      noRows: 'No rows',
    },
  },
  payments: {
    invoiceEvents: {
      date: 'Date',
      message: 'Message',
      noEvents: 'No events found',
    },
  },
  settings: {
    webhooks: {
      delivery: {
        title: 'Delivery history',
        description:
          'Outbound webhook attempts for this store. Failed rows can be retried manually.',
        status: 'Status',
        allStatuses: 'All statuses',
        delivered: 'Delivered',
        failed: 'Failed',
        pending: 'Pending',
        refresh: 'Refresh',
        event: 'Event',
        url: 'URL',
        tries: 'Tries',
        created: 'Created',
        actions: 'Actions',
        details: 'Details',
        retry: 'Retry',
        retrying: 'Retrying…',
        loading: 'Loading deliveries…',
        empty: 'No webhook deliveries yet',
        loadFailed: 'Could not load deliveries',
        deliverySucceeded: 'Delivery succeeded',
        retryFailed: 'Retry failed',
        loadDetailFailed: 'Could not load delivery details',
        detailTitle: 'Delivery #{{id}}',
        detailDesc: 'Outbound webhook attempt details',
        attempts: 'Attempts',
        nextRetry: 'Next retry',
        deliveredAt: 'Delivered',
        lastError: 'Last error',
        payloadPreview: 'Payload preview',
        payloadLoading: ' (loading…)',
        fetchingPayload: 'Fetching payload…',
        noPayload: 'No payload stored',
        retryNow: 'Retry now',
        pageOf: 'Page {{page}} of {{totalPages}} · {{total}} total',
        previousPage: 'Previous page',
        nextPage: 'Next page',
      },
    },
  },
  dashboard: {
    analyticsChart: {
      period: 'Period',
      metric: 'Metric',
      week: 'Week',
      month: 'Month',
      year: 'Year',
      settledVolume: 'Settled volume',
      invoiceCount: 'Invoice count',
      periodTotal: 'Period total',
      peakBucket: 'Peak bucket',
      activeBuckets: 'Active buckets',
      loading: 'Loading analytics…',
      empty: 'No settled activity in this period yet.',
      tooltipVolume: 'Volume',
      tooltipInvoices: 'Invoices',
      weekdays: {
        mon: 'Mon',
        tue: 'Tue',
        wed: 'Wed',
        thu: 'Thu',
        fri: 'Fri',
        sat: 'Sat',
        sun: 'Sun',
      },
      months: {
        jan: 'Jan',
        feb: 'Feb',
        mar: 'Mar',
        apr: 'Apr',
        may: 'May',
        jun: 'Jun',
        jul: 'Jul',
        aug: 'Aug',
        sep: 'Sep',
        oct: 'Oct',
        nov: 'Nov',
        dec: 'Dec',
      },
    },
  },
  auth: {
    shell: {
      home: 'Home',
      tagline: 'Self-hosted payments',
      github: 'GitHub',
    },
  },
}

const zhOverrides = {
  public: {
    plugins: {
      crowdfund: {
        invalidLink: '众筹链接无效',
        notFound: '未找到',
        loadingCampaign: '加载活动中…',
        defaultTitle: '众筹',
        raised: '已筹 {{amount}} {{currency}}',
        goal: '目标 {{amount}} {{currency}}',
        percentFunded: '已完成 {{progress}}%',
        contributionAmount: '捐助金额',
        emailOptional: '邮箱（可选）',
        emailPlaceholder: 'you@example.com',
        unableCreateInvoice: '无法创建发票',
        creatingInvoice: '正在创建发票…',
        contribute: '捐助',
      },
      payButton: {
        invalidLink: '支付按钮链接无效',
        loading: '加载中…',
        title: '使用加密货币支付',
        emailOptional: '邮箱（可选）',
        emailPlaceholder: 'you@example.com',
        unableCreateInvoice: '无法创建发票',
        creatingInvoice: '正在创建发票…',
        continueCheckout: '继续结账',
      },
      pointOfSale: {
        invalidLink: '销售终端链接无效',
        loading: '加载中…',
        title: '销售终端',
        amount: '金额',
        unableCreateInvoice: '无法创建发票',
        creatingInvoice: '正在创建发票…',
        charge: '收款',
      },
    },
  },
  coinSelect: {
    searchPlaceholder: '搜索链或币种…',
    noChainsMatch: '没有匹配“{{query}}”的链。',
    thirdPartyFaucets: '第三方水龙头',
    native: '原生币',
    token: '代币',
    selectChainAndCrypto: '选择链与币种',
  },
  wallets: {
    assets: {
      defi: {
        title: 'DeFi',
        subtitle: '{{chainName}} 上的登记型凭证代币持仓（流动性质押、借贷等）。',
        scanning: '正在扫描 DeFi 持仓…',
        notSupported: '此网络不支持',
        emptyTitle: '未找到 DeFi 持仓',
        emptyDesc: '该地址没有已登记的凭证代币余额。',
        loadFailed: '无法加载 DeFi 持仓',
        protocol: '协议',
        position: '持仓',
        category: '类别',
        balance: '余额',
        openToken: '打开代币',
        categories: {
          liquid_staking: '流动性质押',
          lending: '借贷',
          lp: 'LP',
          yield: '收益',
        },
      },
      nfts: {
        title: 'NFT',
        subtitle: '{{chainName}} 上的索引持仓{{indexerSuffix}}。',
        viaIndexer: ' · 通过 {{indexer}}',
        scanning: '正在扫描 NFT…',
        notSupported: '此网络不支持',
        emptyTitle: '未找到 NFT',
        emptyDesc: '该地址没有已索引的 NFT 持仓。',
        loadFailed: '无法加载 NFT',
        contract: '合约',
      },
      spendingCaps: {
        title: '支出额度',
        subtitle:
          '该钱包在 {{chainName}} 上的 ERC-20 授权。撤销未使用的授权可降低风险。',
        scanning: '正在扫描授权…',
        notSupported: '此网络不支持',
        emptyTitle: '没有活跃的支出额度',
        emptyDesc: '未找到针对已知或近期支出方的非零授权。',
        loadFailed: '无法加载支出额度',
        token: '代币',
        spender: '支出方',
        risk: '风险',
        allowance: '授权额度',
        actions: '操作',
        unlimited: '无限',
        revoke: '撤销',
        revoking: '撤销中…',
        promptRevokePassword: '请输入账号密码以撤销此授权',
        walletPasswordRequired: '需要钱包密码',
        revokeSubmitted: '撤销已提交：{{hash}}…',
        revokeFailed: '撤销失败',
        riskLevel: {
          high: '高',
          medium: '中',
          low: '低',
          unknown: '未知',
        },
      },
    },
    transactionsPanel: {
      checkTransactions: '查看交易',
      title: '交易',
      countRecords: '{{count}} 条链上记录',
      countRecords_plural: '{{count}} 条链上记录',
      noRecords: '该地址暂无链上记录',
      emptyTitle: '尚无交易',
      emptyDesc: '该地址的转入与转出将显示在此处。',
    },
    transactionsTab: {
      hash: '哈希',
      value: '金额',
      asset: '资产',
      type: '类型',
      blockTimestamp: '区块时间',
      status: '状态',
      noRows: '暂无数据',
    },
  },
  payments: {
    invoiceEvents: {
      date: '日期',
      message: '消息',
      noEvents: '暂无事件',
    },
  },
  settings: {
    webhooks: {
      delivery: {
        title: '投递历史',
        description: '本店铺的外发 Webhook 尝试记录。失败项可手动重试。',
        status: '状态',
        allStatuses: '全部状态',
        delivered: '已投递',
        failed: '失败',
        pending: '待处理',
        refresh: '刷新',
        event: '事件',
        url: 'URL',
        tries: '次数',
        created: '创建时间',
        actions: '操作',
        details: '详情',
        retry: '重试',
        retrying: '重试中…',
        loading: '加载投递记录…',
        empty: '尚无 Webhook 投递',
        loadFailed: '无法加载投递记录',
        deliverySucceeded: '投递成功',
        retryFailed: '重试失败',
        loadDetailFailed: '无法加载投递详情',
        detailTitle: '投递 #{{id}}',
        detailDesc: '外发 Webhook 尝试详情',
        attempts: '尝试次数',
        nextRetry: '下次重试',
        deliveredAt: '投递时间',
        lastError: '最近错误',
        payloadPreview: '负载预览',
        payloadLoading: '（加载中…）',
        fetchingPayload: '正在获取负载…',
        noPayload: '未存储负载',
        retryNow: '立即重试',
        pageOf: '第 {{page}} / {{totalPages}} 页 · 共 {{total}} 条',
        previousPage: '上一页',
        nextPage: '下一页',
      },
    },
  },
  dashboard: {
    analyticsChart: {
      period: '周期',
      metric: '指标',
      week: '周',
      month: '月',
      year: '年',
      settledVolume: '结算金额',
      invoiceCount: '发票数量',
      periodTotal: '周期合计',
      peakBucket: '峰值',
      activeBuckets: '有数据时段',
      loading: '加载分析中…',
      empty: '本周期尚无结算活动。',
      tooltipVolume: '金额',
      tooltipInvoices: '发票',
      weekdays: {
        mon: '周一',
        tue: '周二',
        wed: '周三',
        thu: '周四',
        fri: '周五',
        sat: '周六',
        sun: '周日',
      },
      months: {
        jan: '1月',
        feb: '2月',
        mar: '3月',
        apr: '4月',
        may: '5月',
        jun: '6月',
        jul: '7月',
        aug: '8月',
        sep: '9月',
        oct: '10月',
        nov: '11月',
        dec: '12月',
      },
    },
  },
  auth: {
    shell: {
      home: '首页',
      tagline: '自托管支付',
      github: 'GitHub',
    },
  },
}

function isPlainObject(v) {
  return v && typeof v === 'object' && !Array.isArray(v)
}

function deepFillMissing(target, source) {
  for (const key of Object.keys(source)) {
    const sv = source[key]
    const tv = target[key]
    if (isPlainObject(sv)) {
      if (!isPlainObject(tv)) target[key] = {}
      deepFillMissing(target[key], sv)
    } else if (!(key in target)) {
      target[key] = sv
    }
  }
}

function deepAssign(target, source) {
  for (const key of Object.keys(source)) {
    const sv = source[key]
    if (isPlainObject(sv)) {
      if (!isPlainObject(target[key])) target[key] = {}
      deepAssign(target[key], sv)
    } else {
      target[key] = sv
    }
  }
}

const langs = fs.readdirSync(localesDir).filter((d) => {
  const p = path.join(localesDir, d, 'translation.json')
  return fs.statSync(path.join(localesDir, d)).isDirectory() && fs.existsSync(p)
})

for (const lang of langs) {
  const filePath = path.join(localesDir, lang, 'translation.json')
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'))

  if (lang === 'en') {
    deepAssign(data, bundle)
  } else if (lang === 'zh') {
    deepAssign(data, bundle)
    deepAssign(data, zhOverrides)
  } else {
    deepFillMissing(data, bundle)
  }

  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`)
}

console.log(`Merged remaining surface i18n for: ${langs.join(', ')}`)