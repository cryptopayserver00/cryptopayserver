import { authenticator, hotp, totp } from 'otplib'

// Allow ±1 step (±30s). Default window:0 rejects near-boundary / slight clock skew,
// which feels like "correct code fails until I retry".
authenticator.options = { ...authenticator.options, window: 1 }
totp.options = { ...totp.options, window: 1 }

function normalizeOtpToken(token: string): string {
  return String(token || '')
    .replace(/\s+/g, '')
    .trim()
}

export function GenerateAuthenticatorSecret(): string {
  return authenticator.generateSecret()
}

export function VerifyAuthenticator(token: string, secret: string): boolean {
  try {
    const code = normalizeOtpToken(token)
    const key = String(secret || '').trim()
    if (!code || !key) return false
    return authenticator.check(code, key)
  } catch (e) {
    console.error(e)
    return false
  }
}

export function VerifyTOTP(token: string, secret: string): boolean {
  try {
    const code = normalizeOtpToken(token)
    const key = String(secret || '').trim()
    if (!code || !key) return false
    return totp.check(code, key)
  } catch (e) {
    console.error(e)
    return false
  }
}

export function VerifyHOTP(token: string, secret: string, counter: number): boolean {
  try {
    const code = normalizeOtpToken(token)
    const key = String(secret || '').trim()
    if (!code || !key) return false
    return hotp.check(code, key, counter)
  } catch (e) {
    console.error(e)
    return false
  }
}
