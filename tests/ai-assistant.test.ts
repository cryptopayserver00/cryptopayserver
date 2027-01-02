import { describe, expect, it } from 'vitest'
import {
  evaluateQuota,
  quotaRemaining,
  resolveEffectiveLimit,
} from '@/lib/ai/quota'
import {
  currentUsagePeriod,
  maskSecretTail,
  normalizeAiFlag,
  normalizeAiKeyMode,
  normalizePlanCode,
} from '@/lib/ai/constants'
import {
  looksLikeSecretPrompt,
  maskEmail,
  parseAndRedactJson,
  redactSensitiveText,
} from '@/lib/ai/redact'
import { extractOrderIdFromQuestion, extractOrderIds } from '@/lib/ai/context'
import { AI_FLAG, AI_KEY_MODE } from '@/lib/ai/constants'
import { getAiPaidPlan, isAiPaidPlanCode, serializeAiPaidPlans } from '@/lib/ai/plans'
import { getAiBillingConfig, resolveAiBillingConfig } from '@/lib/ai/billing-config'
import { normalizeUsageRange, resolveUsageWindow } from '@/lib/ai/usage-report'

describe('ai quota policy', () => {
  it('uses store override when present, otherwise platform default', () => {
    expect(resolveEffectiveLimit(50, 200)).toBe(50)
    expect(resolveEffectiveLimit(0, 200)).toBe(200)
  })

  it('treats 0 as unlimited remaining', () => {
    expect(quotaRemaining(12, 0)).toBeNull()
    expect(quotaRemaining(12, 20)).toBe(8)
  })

  it('blocks when monthly request or token caps are reached', () => {
    expect(
      evaluateQuota({ requests: 200, tokens: 10 }, { requestLimit: 200, tokenLimit: 1000 }).ok
    ).toBe(false)
    expect(
      evaluateQuota({ requests: 10, tokens: 1000 }, { requestLimit: 200, tokenLimit: 1000 }).ok
    ).toBe(false)
    expect(
      evaluateQuota({ requests: 10, tokens: 10 }, { requestLimit: 200, tokenLimit: 1000 }).ok
    ).toBe(true)
  })
})

describe('ai settings helpers', () => {
  it('normalizes flags, key modes, and plan codes for later billing', () => {
    expect(normalizeAiFlag(true)).toBe(AI_FLAG.On)
    expect(normalizeAiFlag(false)).toBe(AI_FLAG.Off)
    expect(normalizeAiKeyMode('byok')).toBe(AI_KEY_MODE.Byok)
    expect(normalizeAiKeyMode('other')).toBe(AI_KEY_MODE.Platform)
    expect(normalizePlanCode('Pro Plan')).toBe('proplan')
    expect(normalizePlanCode('')).toBe('none')
  })

  it('masks secrets and builds a UTC month period key', () => {
    expect(maskSecretTail('sk-abcd1234')).toBe('••••1234')
    expect(currentUsagePeriod(new Date('2027-01-02T00:00:00Z'))).toBe('2027-01')
  })
})

describe('ai context redaction', () => {
  it('masks emails and strips secret-looking fields', () => {
    expect(maskEmail('alice@example.com')).toBe('a***@example.com')
    expect(redactSensitiveText('please share the mnemonic now')).toContain('[redacted]')
    expect(parseAndRedactJson('{"api_key":"secret","order":"1"}')).toEqual({
      api_key: '[redacted]',
      order: '1',
    })
  })

  it('extracts order ids and rejects secret prompts', () => {
    expect(extractOrderIdFromQuestion('why is 1730000000001 still held?')).toBe('1730000000001')
    expect(extractOrderIds('order 1730000000001 and 1730000000002')).toEqual([
      '1730000000001',
      '1730000000002',
    ])
    expect(looksLikeSecretPrompt('here is my mnemonic')).toBe(true)
    expect(looksLikeSecretPrompt('why is this invoice held?')).toBe(false)
  })
})

describe('ai plan catalog', () => {
  it('exposes starter and pro packages with monthly quotas', () => {
    expect(isAiPaidPlanCode('starter')).toBe(true)
    expect(isAiPaidPlanCode('none')).toBe(false)
    expect(getAiPaidPlan('pro')?.usd).toBe(29)
    expect(serializeAiPaidPlans()).toHaveLength(2)
    expect(getAiPaidPlan('starter')?.monthlyRequestLimit).toBe(200)
  })

  it('treats billing as disabled until a platform store id is set', () => {
    const previous = process.env.PLATFORM_BILLING_STORE_ID
    delete process.env.PLATFORM_BILLING_STORE_ID
    expect(getAiBillingConfig().enabled).toBe(false)
    process.env.PLATFORM_BILLING_STORE_ID = '12'
    expect(getAiBillingConfig().enabled).toBe(true)
    expect(getAiBillingConfig().storeId).toBe(12)
    if (previous === undefined) delete process.env.PLATFORM_BILLING_STORE_ID
    else process.env.PLATFORM_BILLING_STORE_ID = previous
  })

  it('prefers saved admin billing settings, including a payment address', () => {
    const previous = process.env.PLATFORM_BILLING_STORE_ID
    process.env.PLATFORM_BILLING_STORE_ID = '12'
    expect(
      resolveAiBillingConfig({
        billing_configured: 1,
        billing_store_id: 7,
        billing_chain_id: 5,
        billing_network: 2,
        billing_crypto: 'USDC',
        billing_currency: 'USD',
        billing_address: '0xabc',
      })
    ).toMatchObject({
      enabled: true,
      storeId: 7,
      chainId: 5,
      network: 2,
      crypto: 'USDC',
      address: '0xabc',
      source: 'database',
    })
    expect(
      resolveAiBillingConfig({
        billing_configured: 1,
        billing_store_id: 0,
      }).enabled
    ).toBe(false)
    expect(resolveAiBillingConfig({ billing_configured: 0, billing_store_id: 0 }).storeId).toBe(12)
    if (previous === undefined) delete process.env.PLATFORM_BILLING_STORE_ID
    else process.env.PLATFORM_BILLING_STORE_ID = previous
  })

  it('builds usage windows for 7-day, 28-day, and current UTC month views', () => {
    expect(normalizeUsageRange('7d')).toBe('7d')
    expect(normalizeUsageRange('nope')).toBe('28d')
    const now = new Date('2027-01-03T12:00:00Z')
    const week = resolveUsageWindow('7d', now)
    expect(week.from.toISOString()).toBe('2026-12-28T00:00:00.000Z')
    const month = resolveUsageWindow('month', now)
    expect(month.from.toISOString()).toBe('2027-01-01T00:00:00.000Z')
  })
})
