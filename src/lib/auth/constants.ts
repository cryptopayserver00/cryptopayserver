/** Base cookie names (without __Host- prefix). */
export const SESSION_COOKIE_BASE_NAME = 'cps_session'
export const PENDING_2FA_COOKIE_BASE_NAME = 'cps_pending_2fa'

/**
 * Prefer USE_HOST_PREFIX_COOKIES=true on HTTPS apex hosts.
 * Requires Secure + Path=/ and forbids Domain (browser-enforced for __Host-).
 */
export function useHostPrefixCookies(): boolean {
  return (
    process.env.USE_HOST_PREFIX_COOKIES === 'true' ||
    process.env.USE_HOST_PREFIX_COOKIES === '1'
  )
}

export function getSessionCookieName(): string {
  return useHostPrefixCookies()
    ? `__Host-${SESSION_COOKIE_BASE_NAME}`
    : SESSION_COOKIE_BASE_NAME
}

export function getPending2faCookieName(): string {
  return useHostPrefixCookies()
    ? `__Host-${PENDING_2FA_COOKIE_BASE_NAME}`
    : PENDING_2FA_COOKIE_BASE_NAME
}

/** @deprecated Use getSessionCookieName() — kept for grep/docs; equals base name. */
export const SESSION_COOKIE_NAME = SESSION_COOKIE_BASE_NAME
/** @deprecated Use getPending2faCookieName() */
export const PENDING_2FA_COOKIE_NAME = PENDING_2FA_COOKIE_BASE_NAME

export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7 // 7 days
export const PENDING_2FA_MAX_AGE_SECONDS = 60 * 5 // 5 minutes
export const PASSWORD_RESET_MAX_AGE_SECONDS = 60 * 15 // 15 minutes
export const EMAIL_VERIFY_MAX_AGE_SECONDS = 60 * 60 * 24 // 24 hours
export const CRON_HEADER_NAME = 'x-cron-secret'

/** API paths that do not require a logged-in session cookie. */
export const PUBLIC_API_PATHS = new Set([
  '/api/user/login',
  '/api/user/verify_2fa',
  '/api/user/consume_login_code',
  '/api/user/create_user',
  '/api/user/send_reset_email',
  '/api/user/reset_password',
  '/api/user/send_verify_email',
  '/api/user/verify_email',
  '/api/user/logout',
  // Public checkout / payment pages
  '/api/invoice/find_invoice_by_id',
  '/api/invoice/find_invoice_by_source_type',
  '/api/invoice/create_invoice_from_external',
  '/api/paymentrequest/find_payment_request_by_id',
  '/api/pullpayment/find_pull_payment_by_id',
  '/api/payout/find_payout_by_source_type',
  '/api/payout/create_payout',
  '/api/tool/checkout_chain_address',
  '/api/tool/checkout_chain_address_status',
  '/api/tool/find_crypto_price',
  // Support chat for visitors, including guests (images are access-checked in the handler)
  '/api/support/conversation',
  '/api/support/send',
  '/api/support/read',
  '/api/support/upload',
  '/api/support/image',
  // Signed escrow receipts (unguessable id) and store receipt public keys
  '/api/receipt/find_escrow_receipt',
  '/api/receipt/find_escrow_receipt_keys',
  // Public merchant promotion page
  '/api/store/find_public_store_by_id',
  // Plugin public pages (access-token gated in handlers)
  '/api/crowdfund/find_crowdfund_public',
  '/api/crowdfund/create_crowdfund_invoice',
  '/api/paybutton/create_pay_button_invoice',
  '/api/pointofsale/create_point_of_sale_invoice',
  // Shopify inbound webhook (HMAC verified in handler)
  '/api/shopify/webhook',
  // Public AI package catalog for the marketing pricing section
  '/api/billing/ai_plans',
])

export const SCHEDULE_API_PREFIX = '/api/schedule/'

/**
 * Paths that may authenticate with X-API-Key instead of a session cookie.
 * Proxy only skips the session gate for these routes when the header is present;
 * handlers must still call requireAuthOrApiKey / requireApiKey.
 */
export const API_KEY_API_PATHS = new Set([
  '/api/invoice/create_invoice',
  '/api/invoice/find_invoice_by_order_id',
  '/api/invoice/release_invoice_escrow',
  '/api/invoice/refund_invoice_escrow',
  '/api/invoice/create_deposit_sweep_job',
  '/api/invoice/find_escrow_reconciliation',
  '/api/invoice/find_escrow_decisions',
  '/api/agent/store',
  '/api/agent/invoices',
  '/api/agent/invoice',
  '/api/mcp',
])
