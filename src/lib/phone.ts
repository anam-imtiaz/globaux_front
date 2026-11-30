// Accepts digits, spaces, parentheses, dashes and an optional leading "+",
// e.g. "+1 555 000 0000", "(555) 000-0000", "5550000000". 7-20 chars to match
// existing maxLength constraints on phone fields.
export const PHONE_REGEX = /^\+?[\d\s()-]{7,20}$/

export function isValidPhone(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return true
  return PHONE_REGEX.test(trimmed) && /\d/.test(trimmed)
}

export const PHONE_ERROR_MESSAGE = 'Enter a valid phone number'

// Formats digits as the user types into "+CC AAA PPP DDDD" style groups,
// e.g. "15550000000" -> "1 555 000 0000", "+15550000000" -> "+1 555 000 0000".
// Any digits beyond the last 10 are treated as a leading country/area code group.
export function formatPhoneInput(value: string): string {
  const hasPlus = value.trim().startsWith('+')
  const digits = value.replace(/\D/g, '').slice(0, 14)
  if (!digits) return hasPlus ? '+' : ''

  const overflowLen = Math.max(0, digits.length - 10)
  const overflow = digits.slice(0, overflowLen)
  const rest = digits.slice(overflowLen)

  const groups: string[] = []
  if (overflow) groups.push(overflow)
  if (rest.length > 0) groups.push(rest.slice(0, Math.min(3, rest.length)))
  if (rest.length > 3) groups.push(rest.slice(3, Math.min(6, rest.length)))
  if (rest.length > 6) groups.push(rest.slice(6, 10))

  return (hasPlus ? '+' : '') + groups.join(' ')
}
