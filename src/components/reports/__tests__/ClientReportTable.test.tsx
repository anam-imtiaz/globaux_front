import { render, screen } from '@testing-library/react'
import ClientReportTable, { type ClientReportGroup, type ClientReportRow } from '../ClientReportTable'

const COLUMNS = [
  'Booking ID', 'Booking Date', 'Property',
  'Start Date', 'End Date',
  'Orig Qty', 'Orig Revenue', 'Fee %', 'Total Fee',
  'Curr Qty', 'Curr Revenue',
  'Fee Received', 'Fee Recv. Date',
  'Assoc. Fee', 'Assoc. Fee Recv.', 'Leadership Fee', 'Team %',
  'Balance Due', 'AR Status',
]

function makeRow(overrides: Partial<ClientReportRow> = {}): ClientReportRow {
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
    fee_received: 600,
    fee_received_date: '2026-02-15',
    associate_fee: 200,
    associate_fee_received: 150,
    leadership_fee: 100,
    team_percentage: 5,
    balance_due: 150,
    ar_status: 'paid',
    ...overrides,
  }
}

function makeGroup(overrides: Partial<ClientReportGroup> = {}): ClientReportGroup {
  return {
    name: 'Acme Corp',
    total_original_revenue: '5000',
    total_current_revenue: '4000',
    data: [makeRow()],
    ...overrides,
  }
}

describe('ClientReportTable', () => {
  test('renders the results header with client and booking counts', () => {
    render(<ClientReportTable groups={[makeGroup(), makeGroup({ name: 'Beta LLC', data: [makeRow({ booking_id: 'BK-002' })] })]} loading={false} />)

    expect(screen.getByText('Client Report Results')).toBeInTheDocument()
    expect(screen.getByTestId('client-report-count')).toHaveTextContent('2 clients · 2 bookings')
  })

  test('does not show the count while loading', () => {
    render(<ClientReportTable groups={[]} loading={true} />)
    expect(screen.queryByTestId('client-report-count')).not.toBeInTheDocument()
  })

  test('renders exactly the 19 expected column headers, in order', () => {
    render(<ClientReportTable groups={[makeGroup()]} loading={false} />)
    const headers = screen.getAllByRole('columnheader').map(h => h.textContent)
    expect(headers).toEqual(COLUMNS)
  })

  test('shows the empty state when there are no groups', () => {
    render(<ClientReportTable groups={[]} loading={false} />)
    expect(screen.getByText('No records found for the selected criteria.')).toBeInTheDocument()
  })

  test('shows 6 skeleton rows while loading, instead of data or the empty state', () => {
    render(<ClientReportTable groups={[]} loading={true} />)
    expect(screen.queryByText('No records found for the selected criteria.')).not.toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(7) // 1 header row + 6 skeleton rows
  })

  test('renders a group header showing only the client name, with no totals in the header itself', () => {
    render(<ClientReportTable groups={[makeGroup({ name: 'Acme Corp' })]} loading={false} />)

    const header = screen.getByTestId('client-report-group-0')
    expect(header).toHaveTextContent('Acme Corp')
    expect(header).not.toHaveTextContent('$')
  })

  test('numbers rows sequentially across multiple groups', () => {
    render(<ClientReportTable
      groups={[
        makeGroup({ name: 'Acme Corp', data: [makeRow({ booking_id: 'BK-001' }), makeRow({ booking_id: 'BK-002' })] }),
        makeGroup({ name: 'Beta LLC', data: [makeRow({ booking_id: 'BK-003' })] }),
      ]}
      loading={false}
    />)

    expect(screen.getByTestId('client-report-row-0')).toHaveTextContent('#BK-001')
    expect(screen.getByTestId('client-report-row-1')).toHaveTextContent('#BK-002')
    expect(screen.getByTestId('client-report-row-2')).toHaveTextContent('#BK-003')
  })

  test('renders row values with a "#" prefix on the booking id, formatting currency/percent/qty fields', () => {
    render(<ClientReportTable groups={[makeGroup({ data: [makeRow()] })]} loading={false} />)

    const row = screen.getByTestId('client-report-row-0')
    expect(row).toHaveTextContent('#BK-001')
    expect(row).toHaveTextContent('$5,000.00') // original_revenue
    expect(row).toHaveTextContent('15%')        // placement_fee_pct
    expect(row).toHaveTextContent('$750.00')    // total_fee
    expect(row).toHaveTextContent('8')           // current_quantity (fmtQty, no formatting)
    expect(row).toHaveTextContent('$4,000.00')  // current_revenue
    expect(row).toHaveTextContent('$600.00')    // fee_received
    expect(row).toHaveTextContent('$200.00')    // associate_fee
    expect(row).toHaveTextContent('$150.00')    // associate_fee_received / balance_due
    expect(row).toHaveTextContent('$100.00')    // leadership_fee
    expect(row).toHaveTextContent('5%')          // team_percentage
  })

  test('falls back to an em dash for a blank property', () => {
    render(<ClientReportTable groups={[makeGroup({ data: [makeRow({ property: '' })] })]} loading={false} />)
    expect(screen.getByTestId('client-report-row-0')).toHaveTextContent('—')
  })

  test('does not render the client field anywhere, even though it is present on the row', () => {
    render(<ClientReportTable groups={[makeGroup({ data: [makeRow({ client: 'Some Distinctive Client Name Ltd' })] })]} loading={false} />)
    expect(screen.queryByText('Some Distinctive Client Name Ltd')).not.toBeInTheDocument()
  })

  test('renders the leadership_fee field (unlike Brand/City-State Report, which hide it)', () => {
    render(<ClientReportTable groups={[makeGroup({ data: [makeRow({ leadership_fee: 12345 })] })]} loading={false} />)
    expect(screen.getByTestId('client-report-row-0')).toHaveTextContent('$12,345.00')
  })

  test('shows an em dash for fee_received_date when it is "N/A" or blank, without going through fmtDate', () => {
    const { rerender } = render(<ClientReportTable groups={[makeGroup({ data: [makeRow({ fee_received_date: 'N/A' })] })]} loading={false} />)
    expect(screen.getByTestId('client-report-row-0')).toHaveTextContent('—')

    rerender(<ClientReportTable groups={[makeGroup({ data: [makeRow({ fee_received_date: '' })] })]} loading={false} />)
    expect(screen.getByTestId('client-report-row-0')).toHaveTextContent('—')
  })

  test.each([
    ['paid', 'bg-emerald-50'],
    ['overdue', 'bg-red-50'],
    ['bal-due', 'bg-amber-50'],
    ['pending', 'bg-amber-50'],
    ['unknown-status', 'bg-slate-50'],
  ])('applies the correct AR status badge style for "%s"', (status, expectedClass) => {
    render(<ClientReportTable groups={[makeGroup({ data: [makeRow({ ar_status: status })] })]} loading={false} />)
    expect(screen.getByText(status)).toHaveClass(expectedClass)
  })

  test('does not add a "capitalize" class to the AR status badge (unlike Brand/City-State Report)', () => {
    render(<ClientReportTable groups={[makeGroup({ data: [makeRow({ ar_status: 'paid' })] })]} loading={false} />)
    expect(screen.getByText('paid')).not.toHaveClass('capitalize')
  })

  test('shows an em dash instead of a badge for a blank AR status', () => {
    render(<ClientReportTable groups={[makeGroup({ data: [makeRow({ ar_status: '' })] })]} loading={false} />)
    expect(screen.getByTestId('client-report-row-0')).toHaveTextContent('—')
  })

  describe('subtotal row', () => {
    test('formats total_original_revenue/total_current_revenue as currency, with thousands separators', () => {
      render(<ClientReportTable groups={[makeGroup({ total_original_revenue: '12345.6', total_current_revenue: '999' })]} loading={false} />)

      const subtotal = screen.getByTestId('client-report-subtotal-0')
      expect(subtotal).toHaveTextContent('Subtotal — Acme Corp')
      expect(subtotal).toHaveTextContent('$12,345.60')
      expect(subtotal).toHaveTextContent('$999.00')
    })

    test('renders "$0.00" when the total is the string "0"', () => {
      render(<ClientReportTable groups={[makeGroup({ total_original_revenue: '0', total_current_revenue: '0' })]} loading={false} />)

      const subtotal = screen.getByTestId('client-report-subtotal-0')
      expect(subtotal).toHaveTextContent('$0.00')
    })

    test('renders an em dash when the total is an empty string', () => {
      render(<ClientReportTable groups={[makeGroup({ total_original_revenue: '', total_current_revenue: '' })]} loading={false} />)

      const subtotal = screen.getByTestId('client-report-subtotal-0')
      expect(subtotal).toHaveTextContent('—')
    })
  })
})
