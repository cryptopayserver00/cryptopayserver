/** High-level audit categories shown in Settings → Audit log. */
export const AUDIT_CATEGORY = {
  WALLET: 'wallet',
  PAYOUT: 'payout',
  ESCROW: 'escrow',
  ACCESS: 'access',
  SETTINGS: 'settings',
  SYSTEM: 'system',
} as const

export type AuditCategory = (typeof AUDIT_CATEGORY)[keyof typeof AUDIT_CATEGORY]

export const AUDIT_OUTCOME = {
  SUCCESS: 'success',
  FAILURE: 'failure',
  DENIED: 'denied',
} as const

export type AuditOutcome = (typeof AUDIT_OUTCOME)[keyof typeof AUDIT_OUTCOME]

/** Stable action ids — keep snake-ish dotted form for filtering. */
export const AUDIT_ACTION = {
  WALLET_PASSWORD_SET: 'wallet.password.set',
  WALLET_PASSWORD_CHANGE: 'wallet.password.change',
  WALLET_MNEMONIC_REVEAL: 'wallet.mnemonic.reveal',
  WALLET_PRIVATE_KEY_EXPORT: 'wallet.private_key.export',
  WALLET_BACKUP_CONFIRM: 'wallet.backup.confirm',
  WALLET_CREATE: 'wallet.create',
  WALLET_IMPORT_MNEMONIC: 'wallet.import.mnemonic',
  WALLET_IMPORT_PRIVATE_KEY: 'wallet.import.private_key',
  WALLET_IMPORT_HARDWARE: 'wallet.import.hardware',
  WALLET_IMPORT_WATCH_ONLY: 'wallet.import.watch_only',
  WALLET_REVOKE: 'wallet.revoke',

  API_KEY_CREATE: 'api_key.create',
  API_KEY_DELETE: 'api_key.delete',

  USER_ROLE_CREATE: 'user_role.create',
  USER_ROLE_UPDATE: 'user_role.update',
  USER_ROLE_DELETE: 'user_role.delete',
  ROLE_CREATE: 'role.create',
  ROLE_UPDATE: 'role.update',
  ROLE_DELETE: 'role.delete',

  PAYOUT_STATUS_CHANGE: 'payout.status_change',
  PAYOUT_AUTO_SEND_TOGGLE: 'payout.auto_send.toggle',
  PAYOUT_AUTO_SEND_RUN: 'payout.auto_send.run',

  TRANSACTION_SEND: 'transaction.send',

  ESCROW_RELEASE: 'escrow.release',
  ESCROW_REFUND: 'escrow.refund',
  ESCROW_SETTINGS_UPDATE: 'escrow.settings.update',

  AI_SETTINGS_UPDATE: 'ai.settings.update',
  AI_PLATFORM_GRANT: 'ai.platform.grant',
  AI_SUPPORT_DRAFT: 'ai.support.draft',
  AI_REPORT_SUMMARY: 'ai.report.summary',
  AI_RISK_ASSIST: 'ai.risk.assist',
  AI_TROUBLESHOOT: 'ai.troubleshoot',
  AI_PLAN_INVOICE: 'ai.plan.invoice',
  AI_PLAN_ACTIVATE: 'ai.plan.activate',
  AGENT_INVOICE_CREATE: 'agent.invoice.create',
} as const

export type AuditAction = (typeof AUDIT_ACTION)[keyof typeof AUDIT_ACTION]

export const AUDIT_CATEGORY_LABELS: Record<string, string> = {
  [AUDIT_CATEGORY.WALLET]: 'Wallet & keys',
  [AUDIT_CATEGORY.PAYOUT]: 'Payouts',
  [AUDIT_CATEGORY.ESCROW]: 'Escrow',
  [AUDIT_CATEGORY.ACCESS]: 'Team & access',
  [AUDIT_CATEGORY.SETTINGS]: 'Settings',
  [AUDIT_CATEGORY.SYSTEM]: 'System',
}

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  [AUDIT_ACTION.WALLET_PASSWORD_SET]: 'Wallet password set',
  [AUDIT_ACTION.WALLET_PASSWORD_CHANGE]: 'Wallet password changed',
  [AUDIT_ACTION.WALLET_MNEMONIC_REVEAL]: 'Mnemonic revealed',
  [AUDIT_ACTION.WALLET_PRIVATE_KEY_EXPORT]: 'Private key exported',
  [AUDIT_ACTION.WALLET_BACKUP_CONFIRM]: 'Mnemonic backup confirmed',
  [AUDIT_ACTION.WALLET_CREATE]: 'Wallet created',
  [AUDIT_ACTION.WALLET_IMPORT_MNEMONIC]: 'Mnemonic wallet imported',
  [AUDIT_ACTION.WALLET_IMPORT_PRIVATE_KEY]: 'Private key wallet imported',
  [AUDIT_ACTION.WALLET_IMPORT_HARDWARE]: 'Hardware wallet imported',
  [AUDIT_ACTION.WALLET_IMPORT_WATCH_ONLY]: 'Watch-only wallet imported',
  [AUDIT_ACTION.WALLET_REVOKE]: 'Wallet revoked',
  [AUDIT_ACTION.API_KEY_CREATE]: 'API key created',
  [AUDIT_ACTION.API_KEY_DELETE]: 'API key deleted',
  [AUDIT_ACTION.USER_ROLE_CREATE]: 'User invited',
  [AUDIT_ACTION.USER_ROLE_UPDATE]: 'User role updated',
  [AUDIT_ACTION.USER_ROLE_DELETE]: 'User removed',
  [AUDIT_ACTION.ROLE_CREATE]: 'Custom role created',
  [AUDIT_ACTION.ROLE_UPDATE]: 'Custom role updated',
  [AUDIT_ACTION.ROLE_DELETE]: 'Custom role deleted',
  [AUDIT_ACTION.PAYOUT_STATUS_CHANGE]: 'Payout status changed',
  [AUDIT_ACTION.PAYOUT_AUTO_SEND_TOGGLE]: 'Payout auto-send toggled',
  [AUDIT_ACTION.PAYOUT_AUTO_SEND_RUN]: 'Payout auto-send ran',
  [AUDIT_ACTION.TRANSACTION_SEND]: 'On-chain send',
  [AUDIT_ACTION.ESCROW_RELEASE]: 'Escrow released',
  [AUDIT_ACTION.ESCROW_REFUND]: 'Escrow refunded',
  [AUDIT_ACTION.ESCROW_SETTINGS_UPDATE]: 'Escrow settings updated',
  [AUDIT_ACTION.AI_SETTINGS_UPDATE]: 'AI assistant settings updated',
  [AUDIT_ACTION.AI_PLATFORM_GRANT]: 'Platform AI grant updated',
  [AUDIT_ACTION.AI_SUPPORT_DRAFT]: 'AI support draft generated',
  [AUDIT_ACTION.AI_REPORT_SUMMARY]: 'AI report summary generated',
  [AUDIT_ACTION.AI_RISK_ASSIST]: 'AI risk hold assist generated',
  [AUDIT_ACTION.AI_TROUBLESHOOT]: 'AI troubleshoot generated',
  [AUDIT_ACTION.AI_PLAN_INVOICE]: 'AI plan invoice issued',
  [AUDIT_ACTION.AI_PLAN_ACTIVATE]: 'AI plan activated',
  [AUDIT_ACTION.AGENT_INVOICE_CREATE]: 'Agent invoice created',
}
