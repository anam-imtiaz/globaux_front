const MONTH_NUM: Record<string, string> = {
  Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
  Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
}

/**
 * Parses a `DD/Mon/YY` date string (e.g. `05/Jan/26`) into `YYYY-MM-DD`.
 * The 2-digit year is resolved with a sliding window relative to the current
 * year, treating it as the closest calendar year within -89/+10 years of today
 * (e.g. in 2026, `35` -> 2035, `50` -> 1950, `99` -> 1999).
 */
export function parseDMY(s: string | null | undefined): string {
  const m = s?.match(/^(\d{2})\/([A-Za-z]{3})\/(\d{2})$/)
  if (!m) return s ?? ''

  const twoDigit = parseInt(m[3], 10)
  const currentYear = new Date().getFullYear()
  const currentCentury = Math.floor(currentYear / 100) * 100
  const currentTwoDigit = currentYear % 100

  let year = currentCentury + twoDigit
  if (twoDigit - currentTwoDigit > 10) year -= 100
  else if (twoDigit - currentTwoDigit < -89) year += 100

  return `${year}-${MONTH_NUM[m[2]]}-${m[1]}`
}

function toDateString(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Default report date range: the 1st of the current month through the last day
 * of next month, relative to the current date.
 */
export function defaultReportDateRange(now: Date = new Date()): { date_from: string; date_to: string } {
  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const nextMonthEnd = new Date(now.getFullYear(), now.getMonth() + 2, 0)
  return {
    date_from: toDateString(currentMonthStart),
    date_to: toDateString(nextMonthEnd),
  }
}
