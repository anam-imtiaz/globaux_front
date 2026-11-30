import { sanitizeMoneyInput } from './money'

export const PERCENT_ERROR_MESSAGE = 'Enter a percentage between 0 and 100 (e.g. 15 for 15%)'

// Same typing rules as money (digits, one dot, 2 decimals), but never grouped
// with thousands separators since the value is a 0–100 percentage.
export const sanitizePercentInput = sanitizeMoneyInput

export function isValidPercent(raw: string | number | null | undefined): boolean {
  if (raw === '' || raw === null || raw === undefined) return true
  const n = Number(raw)
  return !isNaN(n) && n >= 0 && n <= 100
}
