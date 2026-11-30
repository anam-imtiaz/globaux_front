import { render, screen } from '@testing-library/react'
import BrandReportTable, { type BrandGroup, type BrandDataItem } from '../BrandReportTable'

const COLUMNS = [
  'Booking ID', 'Brand Type', 'Booking Date', 'Property', 'Client', 'Start Date', 'End Date',
  'Orig. Qty', 'Orig. Revenue', 'Placement Fee %', 'Total Fee',
  'Curr. Qty', 'Curr. Revenue', 'Total Fee Received', 'Fee Rec. Date', 'AR Status',
]

function makeItem(overrides: Partial<BrandDataItem> = {}): BrandDataItem {
  return {
    id: 'BK-001',
    added_on: '2026-01-05',
    property: 'Grand Hyatt Dubai',
    client: 'Acme Corp',
    start_date: '2026-02-01',
    end_date: '2026-02-10',
    original_quantity: 10,
    current_quantity: 8,
    original_revenue: 5000,
    current_revenue: 4000,
    percent_fee: 15,
    program_fee: 750,
    fee_received: 600,
    fee_received_date: '2026-02-15',
    team_percentage: 5,
    balance_due: 150,
    ar_status: 'paid',
    ...overrides,
  }
}

function makeBrand(overrides: Partial<BrandGroup> = {}): BrandGroup {
  return {
    name: 'Hyatt',
    total_original_revenue: 5000,
    total_current_revenue: 4000,
    grand_original_revenue: 5000,
    grand_current_revenue: 4000,
    data: [makeItem()],
    ...overrides,
  }
}

describe('BrandReportTable', () => {
  test('renders the results header with brand and booking counts', () => {
    render(<BrandReportTable brands={[makeBrand(), makeBrand({ name: 'Marriott', data: [makeItem({ id: 'BK-002' })] })]} loading={false} />)

    expect(screen.getByText('Brand Report Results')).toBeInTheDocument()
    expect(screen.getByTestId('brand-report-count')).toHaveTextContent('2 brands · 2 bookings')
  })

  test('does not show the count while loading', () => {
    render(<BrandReportTable brands={[]} loading={true} />)
    expect(screen.queryByTestId('brand-report-count')).not.toBeInTheDocument()
  })

  test('renders exactly the expected column headers, in order', () => {
    render(<BrandReportTable brands={[makeBrand()]} loading={false} />)
    const headers = screen.getAllByRole('columnheader').map(h => h.textContent)
    expect(headers).toEqual(COLUMNS)
  })

  test('shows the empty state when there are no brands', () => {
    render(<BrandReportTable brands={[]} loading={false} />)
    expect(screen.getByText('No records found for the selected criteria.')).toBeInTheDocument()
  })

  test('tolerates a non-array brands prop by rendering the empty state instead of throwing', () => {
    render(<BrandReportTable brands={undefined as unknown as BrandGroup[]} loading={false} />)
    expect(screen.getByText('No records found for the selected criteria.')).toBeInTheDocument()
  })

  test('shows 6 skeleton rows while loading, instead of data or the empty state', () => {
    render(<BrandReportTable brands={[]} loading={true} />)
    expect(screen.queryByText('No records found for the selected criteria.')).not.toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(7) // 1 header row + 6 skeleton rows
  })

  test('renders the Major Brand header with just the name, no totals', () => {
    render(<BrandReportTable brands={[makeBrand({ name: 'Hyatt' })]} loading={false} />)

    const header = screen.getByTestId('brand-report-brand-0')
    expect(header).toHaveTextContent('Major Brand: Hyatt')
  })

  test('renders a Major Brand Total row using the brand-level (non-grand) subtotal', () => {
    render(<BrandReportTable brands={[makeBrand({ total_original_revenue: 1234, total_current_revenue: 4321 })]} loading={false} />)

    const subtotal = screen.getByTestId('brand-report-brand-0-subtotal')
    expect(subtotal).toHaveTextContent('Major Brand Total:')
    expect(subtotal).toHaveTextContent('$1,234.00')
    expect(subtotal).toHaveTextContent('$4,321.00')
  })

  test('renders the final grand-total row using the grand totals', () => {
    render(<BrandReportTable brands={[makeBrand({ name: 'Hyatt', grand_original_revenue: 9000, grand_current_revenue: 8000 })]} loading={false} />)

    const total = screen.getByTestId('brand-report-brand-0-total')
    expect(total).toHaveTextContent('Hyatt Total:')
    expect(total).toHaveTextContent('$9,000.00')
    expect(total).toHaveTextContent('$8,000.00')
  })

  test('grand-total row falls back to the subtotal revenue when grand totals are absent', () => {
    const brand = makeBrand({ total_original_revenue: 1234, total_current_revenue: 4321 })
    delete (brand as any).grand_original_revenue
    delete (brand as any).grand_current_revenue
    render(<BrandReportTable brands={[brand]} loading={false} />)

    const total = screen.getByTestId('brand-report-brand-0-total')
    expect(total).toHaveTextContent('$1,234.00')
    expect(total).toHaveTextContent('$4,321.00')
  })

  test('renders a sub-brand header with just its name, followed by its rows and its own total row', () => {
    render(<BrandReportTable
      brands={[makeBrand({
        data: undefined,
        sub_brand_data: [{
          sub_brand_name: 'Hyatt Regency',
          total_original_revenue: 3000,
          total_current_revenue: 2500,
          data: [makeItem({ id: 'BK-010' })],
        }],
      })]}
      loading={false}
    />)

    const subHeader = screen.getByTestId('brand-report-subbrand-0-0')
    expect(subHeader).toHaveTextContent('Sub Brand: Hyatt Regency')
    expect(screen.getByTestId('brand-report-row-0')).toHaveTextContent('BK-010')

    const subtotal = screen.getByTestId('brand-report-subbrand-0-0-subtotal')
    expect(subtotal).toHaveTextContent('Sub Brand Total:')
    expect(subtotal).toHaveTextContent('$3,000.00')
    expect(subtotal).toHaveTextContent('$2,500.00')
  })

  test('renders Major Brand rows before Sub Brand rows, each tagged with its Brand Type', () => {
    render(<BrandReportTable
      brands={[makeBrand({
        data: [makeItem({ id: 'BK-FLAT' })],
        sub_brand_data: [{
          sub_brand_name: 'Hyatt Regency',
          total_original_revenue: 3000,
          total_current_revenue: 2500,
          data: [makeItem({ id: 'BK-SUB' })],
        }],
      })]}
      loading={false}
    />)

    const flatRow = screen.getByTestId('brand-report-row-0')
    expect(flatRow).toHaveTextContent('BK-FLAT')
    expect(flatRow).toHaveTextContent('Major Brand')

    const subRow = screen.getByTestId('brand-report-row-1')
    expect(subRow).toHaveTextContent('BK-SUB')
    expect(subRow).toHaveTextContent('Sub Brand')
  })

  test('numbers rows sequentially across multiple brands', () => {
    render(<BrandReportTable
      brands={[
        makeBrand({ name: 'Hyatt', data: [makeItem({ id: 'BK-001' }), makeItem({ id: 'BK-002' })] }),
        makeBrand({ name: 'Marriott', data: [makeItem({ id: 'BK-003' })] }),
      ]}
      loading={false}
    />)

    expect(screen.getByTestId('brand-report-row-0')).toHaveTextContent('BK-001')
    expect(screen.getByTestId('brand-report-row-1')).toHaveTextContent('BK-002')
    expect(screen.getByTestId('brand-report-row-2')).toHaveTextContent('BK-003')
  })

  test('renders row values, formatting currency/percent fields and falling back to em dash for missing values', () => {
    render(<BrandReportTable brands={[makeBrand({ data: [makeItem({ client: null as any, property: null as any })] })]} loading={false} />)

    const row = screen.getByTestId('brand-report-row-0')
    expect(row).toHaveTextContent('BK-001')
    expect(row).toHaveTextContent('$5,000.00')
    expect(row).toHaveTextContent('$4,000.00')
    expect(row).toHaveTextContent('15%')
    expect(row).toHaveTextContent('$750.00')
    expect(row).toHaveTextContent('$600.00')
    expect(row).toHaveTextContent('—') // client and property are null
  })

  test('blanks the quantity columns and zeroes the total fee for a cancelled booking', () => {
    render(<BrandReportTable brands={[makeBrand({ data: [makeItem({ booking_status: 99, original_quantity: 42, current_quantity: 37, program_fee: 750 })] })]} loading={false} />)

    const row = screen.getByTestId('brand-report-row-0')
    expect(row).not.toHaveTextContent('42')
    expect(row).not.toHaveTextContent('37')
    expect(row).toHaveTextContent('$0.00')
  })

  test.each([
    ['paid', 'bg-emerald-50'],
    ['overdue', 'bg-red-50'],
    ['bal-due', 'bg-amber-50'],
    ['pending', 'bg-amber-50'],
    ['unknown-status', 'bg-slate-50'],
  ])('applies the correct AR status badge style for "%s"', (status, expectedClass) => {
    render(<BrandReportTable brands={[makeBrand({ data: [makeItem({ ar_status: status })] })]} loading={false} />)
    expect(screen.getByText(status)).toHaveClass(expectedClass)
  })

  test('shows an em dash instead of a badge for a blank AR status', () => {
    render(<BrandReportTable brands={[makeBrand({ data: [makeItem({ ar_status: '' })] })]} loading={false} />)
    const row = screen.getByTestId('brand-report-row-0')
    expect(row).toHaveTextContent('—')
  })

  test('does not render the leadership_fee field anywhere', () => {
    render(<BrandReportTable brands={[makeBrand({ data: [makeItem({ leadership_fee: 999 })] })]} loading={false} />)
    expect(screen.queryByText('999')).not.toBeInTheDocument()
    expect(screen.queryByText('$999.00')).not.toBeInTheDocument()
  })
})
