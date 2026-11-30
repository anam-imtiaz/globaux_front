// Strips a typed money value down to digits and a single decimal point,
// capped at 2 decimal places, e.g. "1a2.3.456" -> "12.45".
export function sanitizeMoneyInput(raw: string): string {
  let cleaned = raw.replace(/[^0-9.]/g, '')
  const firstDot = cleaned.indexOf('.')
  if (firstDot !== -1) {
    cleaned = cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '')
    const [intPart, decPart] = cleaned.split('.')
    cleaned = `${intPart}.${decPart.slice(0, 2)}`
  }
  return cleaned
}

export function formatMoneyDisplay(raw: string | number | null | undefined): string {
  if (raw === '' || raw === null || raw === undefined) return ''
  const num = Number(raw)
  if (isNaN(num)) return String(raw)
  return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
