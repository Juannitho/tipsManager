import type { AuditAction, EmploymentType } from '@/types/database'

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: 'Full Time',
  part_time: 'Part Time',
  casual: 'Casual',
}

export const PAY_PERIOD_TABS = ['shifts', 'tip-pool', 'distribution'] as const
export type PayPeriodTab = (typeof PAY_PERIOD_TABS)[number]

export function isPayPeriodTab(value: string | null): value is PayPeriodTab {
  return PAY_PERIOD_TABS.includes(value as PayPeriodTab)
}

export function payPeriodTabUrl(payPeriodId: string, tab: PayPeriodTab = 'shifts'): string {
  return `/pay-periods/${payPeriodId}?tab=${tab}`
}

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  create: 'Create',
  update: 'Update',
  delete: 'Delete',
}
