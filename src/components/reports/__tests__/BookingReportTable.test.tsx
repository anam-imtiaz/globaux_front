import { render, screen, within } from '@testing-library/react'
import BookingReportTable, { type BookingReportRow } from '../BookingReportTable'

const COLUMNS = [
  'Booking ID', 'Booking Date', 'Property', 'Client', 'Start Date', 'End Date',
  'Orig. Qty', 'Orig. Revenue', 'Placement Fee %', 'Total Fee',
  'Curr. Qty', 'Curr. Revenue', 'Total Fee Received', 'Fee Received Date',
  'Leadership Fee', 'Team %', 'Associate Revenue', 'Associate Fee',
  'Assoc. Fee Received', 'Balance Due', 'AR Status',
]

function makeRow(overrides: Partial<BookingReportRow> = {}): BookingReportRow {
  return {
    booking_id: 'BK-001',
    booking_date: '2026-01-05',
    property: 'Grand Hyatt Dubai',
    client: 'Acme Corp',
    start_date: '2026-02-01',
    end_date: '2026-02-10',
    original_quantity: 10,
    original_revenue: 5000,
    placement_fee_pct: 15,
    total_fee: 750,
    current_quantity: 8,
    current_revenue: 4000,
    total_fee_received: 600,
    fee_received_date: '2026-02-15',
    leadership_fee: 100,
    team_pct: 5,
    revenue_associate: 'Jane Doe',
    associate_revenue: 300,
    associate_fee: 200,
    associate_fee_received: 150,
    balance_due: 150,
    ar_status: 'paid',
    region: 'us',
    ...overrides,
  }
}

describe('BookingReportTable', () => {
  test('renders both section headers with record counts', () => {
    render(<BookingReportTable usRows={[makeRow()]} intlRows={[makeRow({ region: 'international' }), makeRow({ region: 'international', booking_id: 'BK-002' })]} loading={false} />)

    expect(screen.getByText('United States Booking')).toBeInTheDocument()
    expect(screen.getByTestId('booking-report-us-count')).toHaveTextContent('1 record')
    expect(screen.getByText('International Booking')).toBeInTheDocument()
    expect(screen.getByTestId('booking-report-intl-count')).toHaveTextContent('2 records')
  })

  test('does not show record counts while loading', () => {
    render(<BookingReportTable usRows={[]} intlRows={[]} loading={true} />)

    expect(screen.queryByTestId('booking-report-us-count')).not.toBeInTheDocument()
    expect(screen.queryByTestId('booking-report-intl-count')).not.toBeInTheDocument()
  })

  test('renders the 21 column headers once, in order, shared by both sections', () => {
    render(<BookingReportTable usRows={[makeRow()]} intlRows={[makeRow({ region: 'international' })]} loading={false} />)

    const headers = screen.getAllByRole('columnheader').map(h => h.textContent)
    expect(headers).toEqual(COLUMNS)
    expect(screen.getAllByRole('table')).toHaveLength(1)
    // Neither section repeats the header row.
    expect(within(screen.getByTestId('booking-report-us-section')).queryAllByRole('columnheader')).toHaveLength(0)
    expect(within(screen.getByTestId('booking-report-intl-section')).queryAllByRole('columnheader')).toHaveLength(0)
  })

  test('the US section comes before the International section under the shared header', () => {
    render(<BookingReportTable usRows={[makeRow()]} intlRows={[makeRow({ region: 'international' })]} loading={false} />)

    const us = screen.getByTestId('booking-report-us-section')
    const intl = screen.getByTestId('booking-report-intl-section')
    const header = screen.getAllByRole('columnheader')[0]
    expect(header.compareDocumentPosition(us) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(us.compareDocumentPosition(intl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(us).getByText('United States Booking')).toBeInTheDocument()
    expect(within(intl).getByText('International Booking')).toBeInTheDocument()
  })

  test('shows "No records found." for an empty section, independently of the other section', () => {
    render(<BookingReportTable usRows={[]} intlRows={[makeRow({ region: 'international' })]} loading={false} />)

    const usSection = within(screen.getByTestId('booking-report-us-section'))
    expect(usSection.getByText('No records found.')).toBeInTheDocument()
    const intlSection = within(screen.getByTestId('booking-report-intl-section'))
    expect(intlSection.queryByText('No records found.')).not.toBeInTheDocument()
  })

  test('shows 4 skeleton rows while loading, instead of data or the empty state', () => {
    render(<BookingReportTable usRows={[]} intlRows={[]} loading={true} />)

    const usSection = within(screen.getByTestId('booking-report-us-section'))
    expect(usSection.queryByText('No records found.')).not.toBeInTheDocument()
    expect(usSection.getAllByRole('row')).toHaveLength(5) // 1 section title row + 4 skeleton rows
  })

  test('renders row values, formatting currency fields and falling back to em dash for missing values', () => {
    render(<BookingReportTable usRows={[makeRow({ property: '', client: '' })]} intlRows={[]} loading={false} />)

    const row = screen.getByTestId('booking-report-row-0')
    expect(row).toHaveTextContent('BK-001')
    expect(row).toHaveTextContent('$5,000.00')
    expect(row).toHaveTextContent('15%')
    expect(row).toHaveTextContent('$750.00')
    expect(row).toHaveTextContent('—') // property and client are blank
  })

  test('renders a positive balance due in red and a zero/negative balance due in emerald', () => {
    // balance_due uses a distinctive value so it can't collide with the other currency
    // columns' formatted output (several default to $150.00 in makeRow()).
    const { rerender } = render(<BookingReportTable usRows={[makeRow({ balance_due: 321 })]} intlRows={[]} loading={false} />)
    let cell = within(screen.getByTestId('booking-report-row-0')).getByText('$321.00')
    expect(cell).toHaveClass('text-red-600')

    rerender(<BookingReportTable usRows={[makeRow({ balance_due: 0 })]} intlRows={[]} loading={false} />)
    cell = within(screen.getByTestId('booking-report-row-0')).getByText('$0.00')
    expect(cell).toHaveClass('text-emerald-600')
  })

  test.each([
    ['paid', 'bg-emerald-50'],
    ['overdue', 'bg-red-50'],
    ['bal-due', 'bg-amber-50'],
    ['pending', 'bg-amber-50'],
    ['unknown-status', 'bg-slate-50'],
  ])('applies the correct AR status badge style for "%s"', (status, expectedClass) => {
    render(<BookingReportTable usRows={[makeRow({ ar_status: status })]} intlRows={[]} loading={false} />)

    expect(screen.getByText(status)).toHaveClass(expectedClass)
  })

  test('shows an em dash for a blank AR status', () => {
    render(<BookingReportTable usRows={[makeRow({ ar_status: '' })]} intlRows={[]} loading={false} />)

    const row = screen.getByTestId('booking-report-row-0')
    expect(row).toHaveTextContent('—')
  })

  test('groups rows by associate with a header row and a summed subtotal row', () => {
    render(<BookingReportTable
      usRows={[
        makeRow({ booking_id: 'BK-001', revenue_associate: 'Jane Doe', original_quantity: 10, original_revenue: 100, total_fee: 10, balance_due: 5 }),
        makeRow({ booking_id: 'BK-002', revenue_associate: 'Jane Doe', original_quantity: 20, original_revenue: 200, total_fee: 20, balance_due: 15 }),
        makeRow({ booking_id: 'BK-003', revenue_associate: 'John Smith', original_quantity: 1, original_revenue: 50, total_fee: 5, balance_due: 1 }),
      ]}
      intlRows={[]}
      loading={false}
    />)

    const usSection = within(screen.getByTestId('booking-report-us-section'))
    expect(usSection.getByText('Associate: Jane Doe')).toBeInTheDocument()
    expect(usSection.getByText('Associate: John Smith')).toBeInTheDocument()

    const janeSubtotal = usSection.getByTestId('booking-report-subtotal-0')
    expect(janeSubtotal).toHaveTextContent('30') // 10 + 20 original quantity
    expect(janeSubtotal).toHaveTextContent('$300.00') // 100 + 200 original revenue
    expect(janeSubtotal).toHaveTextContent('$20.00') // 15 balance_due (5+15=20)

    const johnSubtotal = usSection.getByTestId('booking-report-subtotal-1')
    expect(johnSubtotal).toHaveTextContent('$50.00')
  })

  test('excludes cancelled bookings (status 99) from the associate subtotal and blanks/zeroes their own cells', () => {
    render(<BookingReportTable
      usRows={[
        makeRow({ booking_id: 'BK-001', original_quantity: 10, original_revenue: 100, total_fee: 10, current_quantity: 4, associate_revenue: 8, associate_fee: 6, associate_fee_received: 4, balance_due: 2 }),
        makeRow({
          booking_id: 'BK-002', booking_status: 99,
          original_quantity: 999, current_quantity: 999, total_fee: 999,
          associate_revenue: 999, associate_fee: 999, associate_fee_received: 999, balance_due: 999,
        }),
      ]}
      intlRows={[]}
      loading={false}
    />)

    const cancelledRow = screen.getByTestId('booking-report-row-1')
    // Quantities blank, fee/revenue/balance fields zeroed for the cancelled row itself.
    expect(cancelledRow.textContent).not.toContain('999')

    const subtotal = screen.getByTestId('booking-report-subtotal-0')
    // Only the non-cancelled row's figures should be counted.
    expect(subtotal).toHaveTextContent('10')
    expect(subtotal).not.toHaveTextContent('1009') // 10 + 999 would appear if the cancelled row leaked in
  })

  test('renders a grand total row per region summing every associate group', () => {
    render(<BookingReportTable
      usRows={[
        makeRow({ booking_id: 'BK-001', revenue_associate: 'Jane Doe', original_revenue: 100, balance_due: 7 }),
        makeRow({ booking_id: 'BK-002', revenue_associate: 'John Smith', original_revenue: 250, balance_due: 11 }),
      ]}
      intlRows={[makeRow({ region: 'international', original_revenue: 4321 })]}
      loading={false}
    />)

    const usTotal = within(screen.getByTestId('booking-report-us-section')).getByTestId('booking-report-us-grand-total')
    expect(usTotal).toHaveTextContent('United States Booking Grand Total:')
    expect(usTotal).toHaveTextContent('$350.00') // 100 + 250 across both associates
    expect(usTotal).toHaveTextContent('$18.00') // 7 + 11 balance due

    const intlTotal = within(screen.getByTestId('booking-report-intl-section')).getByTestId('booking-report-intl-grand-total')
    expect(intlTotal).toHaveTextContent('International Booking Grand Total:')
    expect(intlTotal).toHaveTextContent('$4,321.00')
  })

  test('the grand total sits after the last associate subtotal', () => {
    render(<BookingReportTable usRows={[makeRow()]} intlRows={[]} loading={false} />)

    const subtotal = screen.getByTestId('booking-report-subtotal-0')
    const total = screen.getByTestId('booking-report-us-grand-total')
    expect(subtotal.compareDocumentPosition(total) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  test('excludes cancelled bookings from the grand total', () => {
    render(<BookingReportTable
      usRows={[makeRow({ total_fee: 40 }), makeRow({ booking_id: 'BK-002', booking_status: 99, total_fee: 999 })]}
      intlRows={[]}
      loading={false}
    />)

    const total = screen.getByTestId('booking-report-us-grand-total')
    expect(total).toHaveTextContent('$40.00')
    expect(total.textContent).not.toContain('1,039')
  })

  test('omits the grand total for an empty section and while loading', () => {
    const { rerender } = render(<BookingReportTable usRows={[]} intlRows={[makeRow({ region: 'international' })]} loading={false} />)
    expect(screen.queryByTestId('booking-report-us-grand-total')).not.toBeInTheDocument()
    expect(screen.getByTestId('booking-report-intl-grand-total')).toBeInTheDocument()

    rerender(<BookingReportTable usRows={[makeRow()]} intlRows={[]} loading={true} />)
    expect(screen.queryByTestId('booking-report-us-grand-total')).not.toBeInTheDocument()
  })
})
