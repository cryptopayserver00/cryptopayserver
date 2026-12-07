export type NOTIFICATION = {
  id: number
  title: string
  description: string
  status?: boolean
}

/**
 * Preference IDs stored in `notification_settings.notifications` (comma-separated).
 * Keep stable IDs so existing rows remain meaningful where possible.
 */
export const NOTIFICATION_SETTING_ID = {
  ACCOUNT_SECURITY: 1,
  TEAM_INVITES: 2,
  INVOICE_CREATED: 5,
  INVOICE_LATE_PAYMENT: 6,
  INVOICE_EXPIRED: 7,
  INVOICE_SETTLED: 9,
  PAYOUT_UPDATES: 10,
  PAYOUT_APPROVAL: 11,
  WALLET_TRANSACTIONS: 12,
  ESCROW_UPDATES: 13,
  DEPOSIT_SWEEP: 14,
  MULTISIG_SIGNATURES: 15,
} as const

export type NotificationSettingId =
  (typeof NOTIFICATION_SETTING_ID)[keyof typeof NOTIFICATION_SETTING_ID]

/** IDs that existed before escrow/sweep/multisig toggles (used to migrate “enable all”). */
export const LEGACY_NOTIFICATION_SETTING_IDS: readonly number[] = [
  NOTIFICATION_SETTING_ID.ACCOUNT_SECURITY,
  NOTIFICATION_SETTING_ID.TEAM_INVITES,
  NOTIFICATION_SETTING_ID.INVOICE_CREATED,
  NOTIFICATION_SETTING_ID.INVOICE_LATE_PAYMENT,
  NOTIFICATION_SETTING_ID.INVOICE_EXPIRED,
  NOTIFICATION_SETTING_ID.INVOICE_SETTLED,
  NOTIFICATION_SETTING_ID.PAYOUT_UPDATES,
  NOTIFICATION_SETTING_ID.PAYOUT_APPROVAL,
  NOTIFICATION_SETTING_ID.WALLET_TRANSACTIONS,
]

/** Toggles on /account?tab=notifications — 1:1 with real event emitters. */
export const NOTIFICATIONS: NOTIFICATION[] = [
  {
    id: NOTIFICATION_SETTING_ID.ACCOUNT_SECURITY,
    title: 'Account & security',
    description:
      'Sign-ins, password changes, 2FA changes, and API key create/revoke.',
  },
  {
    id: NOTIFICATION_SETTING_ID.TEAM_INVITES,
    title: 'Team invites',
    description: 'When you are invited to join a store team.',
  },
  {
    id: NOTIFICATION_SETTING_ID.INVOICE_CREATED,
    title: 'New invoices',
    description: 'When a new invoice is created for your store.',
  },
  {
    id: NOTIFICATION_SETTING_ID.INVOICE_LATE_PAYMENT,
    title: 'Late invoice payments',
    description: 'When an invoice is paid after it already expired.',
  },
  {
    id: NOTIFICATION_SETTING_ID.INVOICE_EXPIRED,
    title: 'Expired invoices',
    description: 'When an unpaid or partially paid invoice expires.',
  },
  {
    id: NOTIFICATION_SETTING_ID.INVOICE_SETTLED,
    title: 'Settled invoices',
    description: 'When an invoice is fully paid and settled.',
  },
  {
    id: NOTIFICATION_SETTING_ID.PAYOUT_UPDATES,
    title: 'Payouts',
    description: 'Payout status updates such as approved, in progress, or completed.',
  },
  {
    id: NOTIFICATION_SETTING_ID.PAYOUT_APPROVAL,
    title: 'Payout approval',
    description: 'When a payout claim needs your approval.',
  },
  {
    id: NOTIFICATION_SETTING_ID.WALLET_TRANSACTIONS,
    title: 'Wallet transactions',
    description: 'When you send crypto from a store wallet.',
  },
  {
    id: NOTIFICATION_SETTING_ID.ESCROW_UPDATES,
    title: 'Escrow',
    description: 'When escrow is held, released, or refunded on an invoice.',
  },
  {
    id: NOTIFICATION_SETTING_ID.DEPOSIT_SWEEP,
    title: 'CREATE2 deposit sweeps',
    description: 'When a CREATE2 deploy/sweep job completes or fails.',
  },
  {
    id: NOTIFICATION_SETTING_ID.MULTISIG_SIGNATURES,
    title: 'Multisig proposals',
    description: 'When a Tron multisig payout or sweep proposal needs signatures or is broadcast.',
  },
]

/** Display labels stored on `notifications.label`. */
export const NOTIFICATION_TYPE = {
  Account: 'Account',
  Team: 'Team',
  Invoice: 'Invoice',
  Payouts: 'Payouts',
  Transaction: 'Transaction',
  Escrow: 'Escrow',
  Sweep: 'Sweep',
  Multisig: 'Multisig',
} as const
