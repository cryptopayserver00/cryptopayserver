import { describe, expect, it } from 'vitest'
import { buildCreate2DeployPlan } from '../src/lib/create2/deploy-plan'

describe('buildCreate2DeployPlan', () => {
  it('summarizes Nile deploy with deployer as treasury by default', () => {
    const plan = buildCreate2DeployPlan({
      network: 2,
      // Well-formed dummy Base58-looking input is normalized via eth-form helpers when needed;
      // use a fixed eth-form that converts cleanly for plan shape assertions.
      deployerAddress: '0x1111111111111111111111111111111111111111',
    })
    expect(plan.networkLabel).toContain('Nile')
    expect(plan.contracts).toHaveLength(2)
    expect(plan.contracts[0]?.name).toBe('DepositReceiver')
    expect(plan.contracts[1]?.name).toBe('DepositFactory')
    expect(plan.feeLimitSun).toBeGreaterThan(0)
    expect(plan.notes.length).toBeGreaterThan(0)
    expect(plan.deployerAddress.startsWith('T')).toBe(true)
    expect(plan.treasuryAddress).toBe(plan.deployerAddress)
  })
})
