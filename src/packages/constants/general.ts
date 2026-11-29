export const APP_NAME = 'CRYPTOPAYSERVER';
export const APP_DESCRIPTION =
  'Self-hosted multi-chain cryptocurrency payment gateway — invoices, wallets, and payouts on infrastructure you control.';
export const ENV = process.env.NEXT_PUBLIC_ENVIRONMENT ?? 'development';
export const IS_DEVELOPMENT = process.env.NEXT_PUBLIC_ENVIRONMENT === 'development';
export const IS_PRODUCATION = !IS_DEVELOPMENT;

/** Public site origin (no trailing slash). Prefer APP_BASE_URL for self-hosted deploys. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.APP_BASE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  ''
)
  .trim()
  .replace(/\/$/, '')

export const STATIC_ASSETS = '';
export const WALLETCONNECT_PROJECT_ID = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
