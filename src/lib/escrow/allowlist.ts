/** Parse beneficiary allowlist JSON (array of addresses). */
export function parseBeneficiaryAllowlist(raw: unknown): string[] {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw
    if (!Array.isArray(parsed)) return []
    return parsed.map((x) => String(x || '').trim()).filter(Boolean)
  } catch {
    return []
  }
}

/** Normalize for comparison: lowercase 0x EVM; keep Base58 (Tron) exact. */
export function normalizeAllowlistAddress(address: string): string {
  const trimmed = String(address || '').trim()
  if (/^0x[0-9a-fA-F]{40}$/.test(trimmed)) return trimmed.toLowerCase()
  if (/^41[0-9a-fA-F]{40}$/.test(trimmed)) return trimmed.toLowerCase()
  return trimmed
}

export function isAddressAllowlisted(
  address: string,
  allowlist: string[] | unknown
): boolean {
  const target = normalizeAllowlistAddress(address)
  if (!target) return false
  const list = Array.isArray(allowlist) ? allowlist : parseBeneficiaryAllowlist(allowlist)
  return list.some((entry) => normalizeAllowlistAddress(entry) === target)
}

/**
 * When require_beneficiary_allowlist=1, beneficiary must be present and listed.
 * When off, any valid address is accepted (caller still validates chain format).
 */
export function assertBeneficiaryAllowed(params: {
  beneficiaryAddress: string
  requireAllowlist: boolean
  allowlist: string[] | unknown
}): { ok: true } | { ok: false; message: string } {
  const address = String(params.beneficiaryAddress || '').trim()
  if (!params.requireAllowlist) {
    return { ok: true }
  }
  if (!address) {
    return { ok: false, message: 'beneficiary_address required when allowlist is enforced' }
  }
  if (!isAddressAllowlisted(address, params.allowlist)) {
    return {
      ok: false,
      message: 'beneficiary_address is not on the store beneficiary allowlist',
    }
  }
  return { ok: true }
}
