import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const localesDir = path.join(__dirname, '../public/locales')

const enPricing = {
  pageDesc:
    'Self-host for free, or let us run Cloud / Enterprise for you. Optional AI plans are paid by invoice — never a cut of payment volume.',
  sectionTitle: 'Hosting tiers plus optional AI packages — zero payment cut on every plan.',
  sectionBody:
    'Free is full self-host. Cloud is managed hosting. Enterprise is a custom quote. AI Starter and Pro are add-ons you buy on this page; checkout is a CryptoPayServer invoice.',
}

const zhPricing = {
  pageDesc: '免费自托管，或由我们运维 Cloud / Enterprise。可选 AI 套餐通过发票付款 — 从不抽取支付金额。',
  sectionTitle: '托管档位加上可选 AI 套餐 — 每一档都不抽成。',
  sectionBody:
    'Free 是完整自托管。Cloud 是托管运维。Enterprise 为定制报价。AI Starter / Pro 是本页可购买的附加套餐，结账走 CryptoPayServer 发票。',
}

const enAi = {
  eyebrow: 'AI packages',
  title: 'Buy a platform AI plan, or bring your own key.',
  body: 'Hosted stores can pay a monthly invoice for the platform key and quota. Self-hosted stores can keep BYOK at no CPS AI fee. A platform admin can also issue the same invoice for a customer store.',
  quotaNote: '{{requests}} requests / {{tokens}} tokens · {{days}} days',
  signInToBuy: 'Sign in to buy',
  billingOff: 'Billing not configured',
  selfHostHint:
    'This instance has no platform billing store. Self-host operators can grant complimentary AI in /admin/ai, or merchants can use a store key.',
  needStore: 'Create or select a store before buying an AI plan.',
  buyFailed: 'Could not create the AI plan invoice.',
  plans: {
    byok: {
      badge: 'Self-managed',
      name: 'BYOK',
      price: '$0',
      priceNote: 'you pay the model provider',
      summary: 'Save your own OpenAI-compatible key in Settings. CPS records usage and does not charge an AI plan fee.',
      cta: 'Open assistant settings',
      includes: [
        'Read-only invoice, escrow, report, and setup help',
        'Your provider, your model, your bill',
        'Platform monthly caps do not apply',
        'Works on Free, Cloud, and self-host',
      ],
    },
    starter: {
      badge: 'Add-on',
      name: 'AI Starter',
      price: '$9',
      priceNote: 'per store · 30 days',
      summary: 'Platform key with a modest monthly quota. Pay the invoice, then turn the assistant on in Settings.',
      cta: 'Buy Starter',
      includes: [
        '200 platform requests / month',
        '200,000 platform tokens / month',
        'Invoice, report, and diagnosis assistant',
        'Renew by paying another invoice',
      ],
    },
    pro: {
      badge: 'Higher quota',
      name: 'AI Pro',
      price: '$29',
      priceNote: 'per store · 30 days',
      summary: 'Same platform assistant with a larger monthly quota for busier stores.',
      cta: 'Buy Pro',
      includes: [
        '1,000 platform requests / month',
        '1,000,000 platform tokens / month',
        'Same read-only tools as Starter',
        'Renew by paying another invoice',
      ],
    },
    enterpriseAi: {
      badge: 'Custom',
      name: 'Enterprise AI',
      price: 'Custom',
      priceNote: 'quoted with hosting or volume',
      summary: 'Custom quotas, complimentary grants, or a dedicated provider path. Contact the team for a quote.',
      cta: 'Contact on Telegram',
      includes: [
        'Custom monthly request and token caps',
        'Complimentary grants when needed',
        'Support for multi-store rollouts',
        'Quoted after a short scope call',
      ],
    },
  },
}

const zhAi = {
  eyebrow: 'AI 套餐',
  title: '购买平台 AI 套餐，或使用自己的 Key。',
  body: '托管店铺可以按月用发票购买平台 Key 和额度。自托管店铺可用 BYOK，CPS 不收 AI 套餐费。平台管理员也可以给客户店铺开同一张发票。',
  quotaNote: '{{requests}} 次请求 / {{tokens}} tokens · {{days}} 天',
  signInToBuy: '登录后购买',
  billingOff: '尚未配置计费',
  selfHostHint: '本实例未设置平台计费店铺。自托管可在 /admin/ai 做赠予，或让商户使用店铺 Key。',
  needStore: '购买 AI 套餐前请先创建或选择店铺。',
  buyFailed: '无法创建 AI 套餐发票。',
  plans: {
    byok: {
      badge: '自行管理',
      name: 'BYOK',
      price: '$0',
      priceNote: '模型费用由你支付',
      summary: '在设置中保存自己的 OpenAI 兼容 Key。CPS 记录用量，不收 AI 套餐费。',
      cta: '打开助手设置',
      includes: [
        '只读发票、托管、报表和配置帮助',
        '自备服务商、模型和账单',
        '不占用平台月额度',
        'Free、Cloud 与自托管都可用',
      ],
    },
    starter: {
      badge: '附加套餐',
      name: 'AI Starter',
      price: '$9',
      priceNote: '每店铺 · 30 天',
      summary: '平台 Key 与基础月额度。支付发票后，在设置中打开助手。',
      cta: '购买 Starter',
      includes: [
        '每月 200 次平台请求',
        '每月 200,000 平台 tokens',
        '发票、报表和配置助手',
        '再次支付发票即可续期',
      ],
    },
    pro: {
      badge: '更高额度',
      name: 'AI Pro',
      price: '$29',
      priceNote: '每店铺 · 30 天',
      summary: '同样的平台助手，适合更忙的店铺，月额度更大。',
      cta: '购买 Pro',
      includes: [
        '每月 1,000 次平台请求',
        '每月 1,000,000 平台 tokens',
        '与 Starter 相同的只读能力',
        '再次支付发票即可续期',
      ],
    },
    enterpriseAi: {
      badge: '定制',
      name: 'Enterprise AI',
      price: '定制',
      priceNote: '与托管或用量一起报价',
      summary: '定制额度、赠予或专用模型通道。联系团队获取报价。',
      cta: '在 Telegram 联系',
      includes: [
        '定制每月请求与 token 上限',
        '需要时可做赠予开通',
        '支持多店铺落地',
        '简短沟通后报价',
      ],
    },
  },
}

const enFaqs = [
  {
    q: 'How do I pay for platform AI?',
    a: 'Sign in, open Pricing, and buy AI Starter or Pro for the current store. CPS creates an invoice on the platform billing store. After the invoice settles, the plan and quota activate for about 30 days.',
  },
  {
    q: 'Can a platform admin invoice a customer?',
    a: 'Yes. On /admin/ai the platform account can issue a Starter or Pro invoice for any store and send the checkout link. Settlement still activates that store’s plan.',
  },
]

const zhFaqs = [
  {
    q: '如何购买平台 AI？',
    a: '登录后打开定价页，为当前店铺购买 AI Starter 或 Pro。CPS 会在平台计费店铺开出发票。发票结算后，套餐和额度大约生效 30 天。',
  },
  {
    q: '平台管理员能给客户开发票吗？',
    a: '可以。平台账号在 /admin/ai 可为任意店铺开出 Starter 或 Pro 发票并复制结账链接。结算后仍会为该店铺开通套餐。',
  },
]

const cards = {
  en: {
    title: 'AI assistant',
    body: 'Read-only help for invoices, reports, and setup. Use a store key, or buy Starter / Pro on Pricing for the platform key.',
    capabilitiesBody:
      'CryptoPayServer is the open-source gateway behind this stack: checkout, payouts, reporting, multi-chain custody on your host, a read-only AI assistant, and embeddable store plugins.',
  },
  zh: {
    title: 'AI 助手',
    body: '只读解释发票、报表和配置。可用店铺 Key，或在定价页购买 Starter / Pro 使用平台 Key。',
    capabilitiesBody:
      'CryptoPayServer 是这套栈背后的开源网关：结账、出款、报表、多链自托管、只读 AI 助手，以及可嵌入的店铺插件。',
  },
  es: {
    title: 'Asistente de IA',
    body: 'Ayuda de solo lectura para facturas, informes y configuración. Usa una clave de tienda o compra Starter / Pro en Precios.',
  },
  fr: {
    title: 'Assistant IA',
    body: 'Aide en lecture seule pour factures, rapports et configuration. Utilisez une clé boutique, ou achetez Starter / Pro sur Tarifs.',
  },
  ru: {
    title: 'ИИ-ассистент',
    body: 'Только чтение: счета, отчёты и настройка. Ключ магазина или пакет Starter / Pro на странице тарифов.',
  },
  pt: {
    title: 'Assistente de IA',
    body: 'Ajuda somente leitura para faturas, relatórios e configuração. Use a chave da loja ou compre Starter / Pro em Preços.',
  },
  ja: {
    title: 'AIアシスタント',
    body: '請求書・レポート・設定の読み取り専用ヘルプ。店舗キー、または料金ページの Starter / Pro でプラットフォームキーを利用できます。',
  },
  ko: {
    title: 'AI 어시스턴트',
    body: '인보이스, 보고서, 설정을 위한 읽기 전용 도움. 스토어 키를 쓰거나 요금 페이지에서 Starter / Pro를 구매하세요.',
  },
  hi: {
    title: 'AI सहायक',
    body: 'इनवॉइस, रिपोर्ट और सेटअप के लिए केवल-पढ़ने वाली मदद। स्टोर कुंजी इस्तेमाल करें, या Pricing पर Starter / Pro खरीदें।',
  },
}

const enSettings = {
  modePlatformHint:
    'Uses the platform-provided key after this store has an active plan or a complimentary grant. Monthly quotas apply.',
  subscriptionLine: 'Subscription: {{source}} · expires {{expires}}',
  noExpiry: 'no expiry',
  buyPlanHint: 'Platform-key AI on this host needs an active plan.',
  openPricing: 'View AI pricing',
}

const zhSettings = {
  modePlatformHint: '本店铺有有效套餐或赠予后，使用平台 Key，并受每月额度限制。',
  subscriptionLine: '订阅：{{source}} · 到期 {{expires}}',
  noExpiry: '无到期日',
  buyPlanHint: '本站点使用平台 Key 需要有效套餐。',
  openPricing: '查看 AI 定价',
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function writeJson(file, data) {
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
}

function insertAiCard(welcome, lang) {
  if (!welcome?.capabilityCards || !Array.isArray(welcome.capabilityCards)) return
  const copy = cards[lang] || cards.en
  const exists = welcome.capabilityCards.some((item) => item.title === copy.title)
  if (!exists) {
    const last = welcome.capabilityCards.pop()
    welcome.capabilityCards.push({ title: copy.title, body: copy.body })
    if (last) welcome.capabilityCards.push(last)
  }
  if (copy.capabilitiesBody) welcome.capabilitiesBody = copy.capabilitiesBody
}

function patchTranslation(lang) {
  const file = path.join(localesDir, lang, 'translation.json')
  const data = readJson(file)
  data.pricing = data.pricing || {}
  data.pricing.ai = lang === 'zh' ? zhAi : enAi
  Object.assign(data.pricing, lang === 'zh' ? zhPricing : enPricing)
  const extraFaqs = lang === 'zh' ? zhFaqs : enFaqs
  const faqs = Array.isArray(data.pricing.faqs) ? data.pricing.faqs : []
  for (const item of extraFaqs) {
    if (!faqs.some((row) => row.q === item.q)) faqs.push(item)
  }
  data.pricing.faqs = faqs
  insertAiCard(data.welcome, lang)
  data.settings = data.settings || {}
  data.settings.ai = { ...(data.settings.ai || {}), ...(lang === 'zh' ? zhSettings : enSettings) }
  writeJson(file, data)
}

function patchFragment(lang) {
  const file = path.join(localesDir, '_fragments', `homepage.${lang}.json`)
  if (!fs.existsSync(file)) return
  const data = readJson(file)
  insertAiCard(data.welcome, lang)
  writeJson(file, data)
}

for (const lang of ['en', 'zh', 'es', 'fr', 'ru', 'pt', 'ja', 'ko', 'hi']) {
  patchTranslation(lang)
  patchFragment(lang)
}
