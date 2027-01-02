export const WALLET_KIND = {
  Hd: 'hd',
  ImportedPk: 'imported_pk',
  Hardware: 'hardware',
  WatchOnly: 'watch_only',
} as const

export type WalletKind = (typeof WALLET_KIND)[keyof typeof WALLET_KIND]

export const HARDWARE_VENDOR = {
  Ledger: 'ledger',
  Trezor: 'trezor',
} as const

export type HardwareVendor = (typeof HARDWARE_VENDOR)[keyof typeof HARDWARE_VENDOR]

export const RECEIVE_ONLY_MESSAGE =
  'This store wallet is receive-only. It can create invoices and show balances, but it cannot spend in CryptoPayServer.'

export const HARDWARE_RECEIVE_ONLY_MESSAGE = RECEIVE_ONLY_MESSAGE

export function normalizeWalletKind(raw: unknown): WalletKind {
  const kind = String(raw || WALLET_KIND.Hd).trim().toLowerCase()
  if (kind === WALLET_KIND.ImportedPk) return WALLET_KIND.ImportedPk
  if (kind === WALLET_KIND.Hardware) return WALLET_KIND.Hardware
  if (kind === WALLET_KIND.WatchOnly) return WALLET_KIND.WatchOnly
  return WALLET_KIND.Hd
}

export function isHardwareWalletKind(raw: unknown): boolean {
  return normalizeWalletKind(raw) === WALLET_KIND.Hardware
}

export function isWatchOnlyWalletKind(raw: unknown): boolean {
  return normalizeWalletKind(raw) === WALLET_KIND.WatchOnly
}

export function isReceiveOnlyWalletKind(raw: unknown): boolean {
  const kind = normalizeWalletKind(raw)
  return kind === WALLET_KIND.Hardware || kind === WALLET_KIND.WatchOnly
}

export function normalizeHardwareVendor(raw: unknown): HardwareVendor | null {
  const vendor = String(raw || '').trim().toLowerCase()
  if (vendor === HARDWARE_VENDOR.Ledger) return HARDWARE_VENDOR.Ledger
  if (vendor === HARDWARE_VENDOR.Trezor) return HARDWARE_VENDOR.Trezor
  return null
}
