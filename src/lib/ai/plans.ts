export type AiPaidPlanCode = 'starter' | 'pro'

export type AiPaidPlan = {
  code: AiPaidPlanCode
  usd: number
  days: number
  monthlyRequestLimit: number
  monthlyTokenLimit: number
}

/** Hosted AI add-on catalog. Quotas apply to the platform key. */
export const AI_PAID_PLANS: Record<AiPaidPlanCode, AiPaidPlan> = {
  starter: {
    code: 'starter',
    usd: 9,
    days: 30,
    monthlyRequestLimit: 200,
    monthlyTokenLimit: 200000,
  },
  pro: {
    code: 'pro',
    usd: 29,
    days: 30,
    monthlyRequestLimit: 1000,
    monthlyTokenLimit: 1000000,
  },
}

export const AI_PAID_PLAN_LIST = Object.values(AI_PAID_PLANS)

export function isAiPaidPlanCode(value: unknown): value is AiPaidPlanCode {
  return value === 'starter' || value === 'pro'
}

export function getAiPaidPlan(value: unknown): AiPaidPlan | null {
  return isAiPaidPlanCode(value) ? AI_PAID_PLANS[value] : null
}

export function serializeAiPaidPlans() {
  return AI_PAID_PLAN_LIST.map((plan) => ({
    code: plan.code,
    usd: plan.usd,
    days: plan.days,
    monthlyRequestLimit: plan.monthlyRequestLimit,
    monthlyTokenLimit: plan.monthlyTokenLimit,
  }))
}
