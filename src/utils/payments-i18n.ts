import type { TFunction } from 'i18next'
import {
  ORDER_STATUS,
  ORDER_TIME,
  PAYMENT_REQUEST_STATUS,
  PULL_PAYMENT_STATUS,
  PAYOUT_STATUS,
  REPORT_STATUS,
  INVOICE_SOURCE_TYPE,
  PAYOUT_SOURCE_TYPE,
} from '@/packages/constants'

/** Maps API/UI constant string values to `payments.*` translation keys. */
const LABEL_KEY_BY_VALUE: Record<string, string> = {
  [ORDER_STATUS.AllStatus]: 'payments.filters.allStatus',
  [ORDER_STATUS.Settled]: 'payments.orderStatus.settled',
  [ORDER_STATUS.Processing]: 'payments.orderStatus.processing',
  [ORDER_STATUS.Expired]: 'payments.orderStatus.expired',
  [ORDER_STATUS.Invalid]: 'payments.orderStatus.invalid',
  [ORDER_TIME.AllTime]: 'payments.filters.allTime',
  [ORDER_TIME.Last24Hours]: 'payments.orderTime.last24Hours',
  [ORDER_TIME.Last3Days]: 'payments.orderTime.last3Days',
  [ORDER_TIME.Last7Days]: 'payments.orderTime.last7Days',
  [PAYMENT_REQUEST_STATUS.AllStatus]: 'payments.filters.allStatus',
  [PAYMENT_REQUEST_STATUS.Pending]: 'payments.paymentRequestStatus.pending',
  [PAYMENT_REQUEST_STATUS.Settled]: 'payments.paymentRequestStatus.settled',
  [PAYMENT_REQUEST_STATUS.Expired]: 'payments.paymentRequestStatus.expired',
  [PAYMENT_REQUEST_STATUS.Archived]: 'payments.paymentRequestStatus.archived',
  [PULL_PAYMENT_STATUS.Active]: 'payments.pullPaymentStatus.active',
  [PULL_PAYMENT_STATUS.Expired]: 'payments.pullPaymentStatus.expired',
  [PULL_PAYMENT_STATUS.Settled]: 'payments.pullPaymentStatus.settled',
  [PULL_PAYMENT_STATUS.Archived]: 'payments.pullPaymentStatus.archived',
  [PULL_PAYMENT_STATUS.Future]: 'payments.pullPaymentStatus.future',
  [PAYOUT_STATUS.AwaitingApproval]: 'payments.payoutStatus.awaitingApproval',
  [PAYOUT_STATUS.AwaitingPayment]: 'payments.payoutStatus.awaitingPayment',
  [PAYOUT_STATUS.InProgress]: 'payments.payoutStatus.inProgress',
  [PAYOUT_STATUS.Completed]: 'payments.payoutStatus.completed',
  [PAYOUT_STATUS.Cancelled]: 'payments.payoutStatus.cancelled',
  [REPORT_STATUS.All]: 'payments.reportStatus.all',
  [REPORT_STATUS.Invoice]: 'payments.reportStatus.invoice',
  [REPORT_STATUS.PaymentRequest]: 'payments.reportStatus.paymentRequest',
  [REPORT_STATUS.PullPayment]: 'payments.reportStatus.pullPayment',
  [REPORT_STATUS.Payout]: 'payments.reportStatus.payout',
  [REPORT_STATUS.Sales]: 'payments.reportStatus.sales',
  [REPORT_STATUS.Wallets]: 'payments.reportStatus.wallets',
  [INVOICE_SOURCE_TYPE.Invoice]: 'payments.sourceType.invoice',
  [INVOICE_SOURCE_TYPE.PaymentRequest]: 'payments.sourceType.paymentRequest',
  [INVOICE_SOURCE_TYPE.PullPayment]: 'payments.sourceType.pullPayment',
  [INVOICE_SOURCE_TYPE.Payout]: 'payments.sourceType.payout',
  [INVOICE_SOURCE_TYPE.Sales]: 'payments.sourceType.sales',
  [INVOICE_SOURCE_TYPE.Wallets]: 'payments.sourceType.wallets',
}

export function tPaymentLabel(t: TFunction, value: string): string {
  if (!value) return value
  const key = LABEL_KEY_BY_VALUE[value]
  return key ? t(key) : value
}

export function tPayoutSourceLabel(t: TFunction, sourceType: string): string {
  switch (sourceType) {
    case PAYOUT_SOURCE_TYPE.EscrowPlatform:
      return t('payments.payoutSource.escrowPlatform')
    case PAYOUT_SOURCE_TYPE.EscrowBeneficiary:
      return t('payments.payoutSource.escrowBeneficiary')
    case PAYOUT_SOURCE_TYPE.EscrowRefund:
      return t('payments.payoutSource.escrowRefund')
    case PAYOUT_SOURCE_TYPE.PullPayment:
      return t('payments.payoutSource.pullPayment')
    default:
      return sourceType || '—'
  }
}

export function gridPageOf(t: TFunction, current: number, total: number): string {
  return t('grid.pagination.pageOf', { current, total })
}

export const ALL_CHAINS_VALUE = 'All Chains' as const