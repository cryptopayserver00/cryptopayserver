/** Public pricing tier ids + contact URLs (copy lives in i18n). */
export const CPS_TELEGRAM_URL = 'https://t.me/cryptopayserver'
export const CPS_DISCORD_URL = 'https://discord.gg/JCMwAkaAdy'
export const CPS_DOCS_URL = 'https://docs.cryptopayserver.online'
export const CPS_GITHUB_URL = 'https://github.com/cryptopayserver00/cryptopayserver'

export type PricingPlanId = 'free' | 'cloud' | 'enterprise'

export type PricingPlan = {
  id: PricingPlanId
}

export const PRICING_PLANS: PricingPlan[] = [
  { id: 'free' },
  { id: 'cloud' },
  { id: 'enterprise' },
]
