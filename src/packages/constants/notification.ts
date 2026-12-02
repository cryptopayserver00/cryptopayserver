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
} as const

export type NotificationSettingId =
  (typeof NOTIFICATION_SETTING_ID)[keyof typeof NOTIFICATION_SETTING_ID]

/** Toggles on /account?tab=notifications — 1:1 with real event emitters. */
export const NOTIFICATIONS: NOTIFICATION[] = [
  {
    id: NOTIFICATION_SETTING_ID.ACCOUNT_SECURITY,
    title: 'Account & security',
    description: 'Alerts when someone signs in to your account.',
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
]

/** Display labels stored on `notifications.label`. */
export const NOTIFICATION_TYPE = {
  Account: 'Account',
  Team: 'Team',
  Invoice: 'Invoice',
  Payouts: 'Payouts',
  Transaction: 'Transaction',
} as const
