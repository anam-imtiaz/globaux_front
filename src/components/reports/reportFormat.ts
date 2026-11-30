// Frozen header for report tables: the table scrolls inside a viewport-height box
// (both axes), so a `sticky top-0` thead stays pinned while scrolling down. A plain
// overflow-x-auto wrapper would capture the sticky and the header would scroll away.
export const REPORT_SCROLL_BOX = 'overflow-auto max-h-[calc(100vh-12rem)]'
// Opaque background so rows don't show through; inset shadow stands in for the
// bottom border, which a sticky row drops when it detaches.
export const REPORT_STICKY_HEAD = 'sticky top-0 z-20 bg-slate-50 shadow-[inset_0_-1px_0_#e2e8f0]'

export function arStatusStyle(s?: string | null): string {
  const lower = (s ?? '').toLowerCase()
  if (lower === 'paid')    return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
  if (lower === 'overdue') return 'bg-red-50 text-red-700 ring-1 ring-red-200'
  if (lower === 'bal-due') return 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
  if (lower === 'pending') return 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
  return 'bg-slate-50 text-slate-600 ring-1 ring-slate-200'
}

export function formatCurrency(n?: number | string | null): string {
  if (n === null || n === undefined || n === '' || n === 'N/A') return '—'
  const num = typeof n === 'string' ? parseFloat(n.replace(/,/g, '')) : n
  if (isNaN(num)) return String(n)
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(num)
}
