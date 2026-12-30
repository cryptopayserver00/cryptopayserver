import type { TFunction } from 'i18next'
import type { EscrowReceiptEnvelope } from '@/utils/escrow-receipt'

export function downloadReceipt(receipt: EscrowReceiptEnvelope, receiptId: string) {
  const blob = new Blob([`${JSON.stringify(receipt, null, 2)}\n`], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `escrow-receipt-${receiptId.replace(/[^a-zA-Z0-9_-]/g, '')}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function decisionTypeLabel(t: TFunction, type: string, phase?: string) {
  if (type === 'release') return t('escrowReceipt.type.release')
  return phase === 'post_release'
    ? t('escrowReceipt.type.postReleaseRefund')
    : t('escrowReceipt.type.refund')
}

export function formatReceiptTime(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}
