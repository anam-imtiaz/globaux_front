// Standard single-address check: local@domain.tld, no spaces.
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return true
  return EMAIL_REGEX.test(trimmed)
}

// For CC-style fields holding a comma/semicolon separated list of addresses.
export function isValidEmailList(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return true
  return trimmed
    .split(/[,;]/)
    .map(addr => addr.trim())
    .every(addr => addr !== '' && EMAIL_REGEX.test(addr))
}

// Some legacy records store the literal text "NULL" instead of a real null
// value for email fields; treat that the same as empty when displaying it.
export function cleanLegacyEmailValue(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim()
  return trimmed.toUpperCase() === 'NULL' ? '' : trimmed
}

export const EMAIL_ERROR_MESSAGE = 'Enter a valid email address'
export const EMAIL_LIST_ERROR_MESSAGE = 'Enter valid, comma-separated email addresses'
