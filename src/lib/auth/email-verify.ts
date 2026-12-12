/** True when this account must confirm email before establishing a session. */
export function isEmailVerificationBlocking(user: {
  email_verify_required: number | null | undefined
  email_verified_at: Date | string | null | undefined
}): boolean {
  return Number(user.email_verify_required || 0) === 1 && !user.email_verified_at
}
