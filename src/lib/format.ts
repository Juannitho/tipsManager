const DATE_LOCALE = 'en-AU'
const CURRENCY = 'AUD'

export function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString(DATE_LOCALE, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat(DATE_LOCALE, {
    style: 'currency',
    currency: CURRENCY,
  }).format(amount)
}

/** For fractional values (0–1), e.g. 0.55 → 55.00% */
export function formatPercent(value: number, decimals = 2): string {
  return `${(value * 100).toFixed(decimals)}%`
}

/** area_share stores area.percentage on a 0–100 scale (e.g. 55), not a fraction */
export function formatAreaShare(value: number, decimals = 2): string {
  return `${value.toFixed(decimals)}%`
}

export function formatMultiplier(value: number): string {
  return `${value.toFixed(2)}×`
}
