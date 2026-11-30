import { render, screen } from '@testing-library/react'
import CityStateReportTable, { type CityGroup, type CityReportRow, type CityStateReportRow } from '../CityStateReportTable'

const COLUMNS = [
  'Booking ID', 'Added On', 'Property', 'Client', 'Start Date', 'End Date',
  'Orig. Qty', 'Curr. Qty', 'Orig. Revenue', 'Curr. Revenue', 'Fee %',
  'Program Fee', 'Fee Received', 'Fee Rec. Date', 'Team %', 'Balance Due', 'AR Status',
]

function makeItem(overrides: Partial<CityReportRow> = {}): CityReportRow {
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

function makeGroup(overrides: Partial<CityGroup> = {}): CityGroup {
  return {
    name: 'Dubai',
    total_original_revenue: 5000,
    total_current_revenue: 4000,
    grand_original_revenue: 5000,
    grand_current_revenue: 4000,
    data: [makeItem()],
    ...overrides,
  }
}

describe('CityStateReportTable', () => {
  test('renders the results header labeled for the "city" reportType, with group and booking counts', () => {
    // The pluralization is a naive `${label.toLowerCase()}s` suffix, so "city" becomes
    // "citys" (not "cities") once count !== 1 — pinning the real output, not the ideal one.
    render(<CityStateReportTable cityGroups={[makeGroup(), makeGroup({ name: 'Riyadh', data: [makeItem({ id: 'BK-002' })] })]} loading={false} reportType="city" />)

    expect(screen.getByText('City Report Results')).toBeInTheDocument()
    expect(screen.getByTestId('city-state-report-count')).toHaveTextContent('2 citys · 2 bookings')
  })

  test('renders the results header labeled for the "state" reportType', () => {
    render(<CityStateReportTable cityGroups={[makeGroup({ name: 'Texas' })]} loading={false} reportType="state" />)

    expect(screen.getByText('State Report Results')).toBeInTheDocument()
    expect(screen.getByTestId('city-state-report-count')).toHaveTextContent('1 state · 1 booking')
  })

  test('does not show the count while loading', () => {
    render(<CityStateReportTable cityGroups={[]} loading={true} reportType="city" />)
    expect(screen.queryByTestId('city-state-report-count')).not.toBeInTheDocument()
  })

  test('renders exactly the 17 expected column headers, in order', () => {
    render(<CityStateReportTable cityGroups={[makeGroup()]} loading={false} reportType="city" />)
    const headers = screen.getAllByRole('columnheader').map(h => h.textContent)
    expect(headers).toEqual(COLUMNS)
  })

  test('shows the empty state and a "0 records" count when there are no groups and no flat rows', () => {
    render(<CityStateReportTable cityGroups={undefined} rows={[]} loading={false} reportType="city" />)

    expect(screen.getByText('No records found for the selected criteria.')).toBeInTheDocument()
    expect(screen.getByTestId('city-state-report-count')).toHaveTextContent('0 records')
  })

  test('an empty cityGroups array falls back to the flat/rows empty state rather than a "0 cities" grouped state', () => {
    render(<CityStateReportTable cityGroups={[]} rows={[]} loading={false} reportType="city" />)

    expect(screen.getByText('No records found for the selected criteria.')).toBeInTheDocument()
    expect(screen.getByTestId('city-state-report-count')).toHaveTextContent('0 records')
    expect(screen.getByTestId('city-state-report-count')).not.toHaveTextContent('cities')
  })

  test('shows 6 skeleton rows while loading, instead of data or the empty state', () => {
    render(<CityStateReportTable cityGroups={[]} loading={true} reportType="city" />)
    expect(screen.queryByText('No records found for the selected criteria.')).not.toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(7) // 1 header row + 6 skeleton rows
  })

  test('renders a group header labeled "City: <name>" with grand-total revenue', () => {
    render(<CityStateReportTable cityGroups={[makeGroup({ name: 'Dubai', grand_original_revenue: 9000, grand_current_revenue: 8000 })]} loading={false} reportType="city" />)

    const header = screen.getByTestId('city-state-report-group-0')
    expect(header).toHaveTextContent('City: Dubai')
    expect(header).toHaveTextContent('$9,000.00')
    expect(header).toHaveTextContent('$8,000.00')
  })

  test('renders a group header labeled "State: <name>" for the state reportType', () => {
    render(<CityStateReportTable cityGroups={[makeGroup({ name: 'Texas' })]} loading={false} reportType="state" />)

    expect(screen.getByTestId('city-state-report-group-0')).toHaveTextContent('State: Texas')
  })

  test('group header falls back to the subtotal revenue when grand totals are absent', () => {
    const group = makeGroup({ total_original_revenue: 1234, total_current_revenue: 4321 })
    delete (group as any).grand_original_revenue
    delete (group as any).grand_current_revenue
    render(<CityStateReportTable cityGroups={[group]} loading={false} reportType="city" />)

    const header = screen.getByTestId('city-state-report-group-0')
    expect(header).toHaveTextContent('$1,234.00')
    expect(header).toHaveTextContent('$4,321.00')
  })

  test('numbers rows sequentially across multiple groups', () => {
    render(<CityStateReportTable
      cityGroups={[
        makeGroup({ name: 'Dubai', data: [makeItem({ id: 'BK-001' }), makeItem({ id: 'BK-002' })] }),
        makeGroup({ name: 'Riyadh', data: [makeItem({ id: 'BK-003' })] }),
      ]}
      loading={false}
      reportType="city"
    />)

    expect(screen.getByTestId('city-state-report-row-0')).toHaveTextContent('BK-001')
    expect(screen.getByTestId('city-state-report-row-1')).toHaveTextContent('BK-002')
    expect(screen.getByTestId('city-state-report-row-2')).toHaveTextContent('BK-003')
  })

  test('renders row values, formatting currency/percent fields and falling back to em dash for missing values', () => {
    render(<CityStateReportTable cityGroups={[makeGroup({ data: [makeItem({ client: null as any, property: null as any })] })]} loading={false} reportType="city" />)

    const row = screen.getByTestId('city-state-report-row-0')
    expect(row).toHaveTextContent('BK-001')
    expect(row).toHaveTextContent('$5,000.00')
    expect(row).toHaveTextContent('$4,000.00')
    expect(row).toHaveTextContent('15%')
    expect(row).toHaveTextContent('$750.00')
    expect(row).toHaveTextContent('$600.00')
    expect(row).toHaveTextContent('$150.00')
    expect(row).toHaveTextContent('—') // client and property are null
  })

  test.each([
    ['paid', 'bg-emerald-50'],
    ['overdue', 'bg-red-50'],
    ['bal-due', 'bg-amber-50'],
    ['pending', 'bg-amber-50'],
    ['unknown-status', 'bg-slate-50'],
  ])('applies the correct AR status badge style for "%s"', (status, expectedClass) => {
    render(<CityStateReportTable cityGroups={[makeGroup({ data: [makeItem({ ar_status: status })] })]} loading={false} reportType="city" />)
    expect(screen.getByText(status)).toHaveClass(expectedClass)
  })

  test('shows an em dash instead of a badge for a blank AR status', () => {
    render(<CityStateReportTable cityGroups={[makeGroup({ data: [makeItem({ ar_status: '' })] })]} loading={false} reportType="city" />)
    expect(screen.getByTestId('city-state-report-row-0')).toHaveTextContent('—')
  })

  test('does not render the leadership_fee field anywhere', () => {
    render(<CityStateReportTable cityGroups={[makeGroup({ data: [makeItem({ leadership_fee: 999 } as any)] })]} loading={false} reportType="city" />)
    expect(screen.queryByText('999')).not.toBeInTheDocument()
    expect(screen.queryByText('$999.00')).not.toBeInTheDocument()
  })

  describe('flat rows fallback (legacy CityStateReportRow shape)', () => {
    function makeFlatRow(overrides: Partial<CityStateReportRow> = {}): CityStateReportRow {
      return {
        booking_id: 'BK-100',
        booking_date: '2026-01-05',
        property: 'Ritz Carlton',
        client: 'Beta LLC',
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
        ar_status: 'paid',
        ...overrides,
      }
    }

    test('renders flat rows without any grouping header, remapping legacy field names', () => {
      render(<CityStateReportTable rows={[makeFlatRow()]} loading={false} reportType="city" />)

      expect(screen.queryByTestId('city-state-report-group-0')).not.toBeInTheDocument()
      const row = screen.getByTestId('city-state-report-row-0')
      expect(row).toHaveTextContent('BK-100')
      expect(row).toHaveTextContent('$5,000.00') // original_revenue
      expect(row).toHaveTextContent('15%')        // placement_fee_pct -> percent_fee
      expect(row).toHaveTextContent('$750.00')    // total_fee -> program_fee
      expect(row).toHaveTextContent('$600.00')    // total_fee_received -> fee_received
    })

    test('shows a flat "N records" count instead of a grouped count', () => {
      render(<CityStateReportTable rows={[makeFlatRow(), makeFlatRow({ booking_id: 'BK-101' })]} loading={false} reportType="city" />)
      expect(screen.getByTestId('city-state-report-count')).toHaveTextContent('2 records')
    })

    test('team_percentage and balance_due are not mapped from the legacy shape and always render as an em dash', () => {
      render(<CityStateReportTable rows={[makeFlatRow()]} loading={false} reportType="city" />)
      const row = screen.getByTestId('city-state-report-row-0')
      // Neither field exists on CityStateReportRow, so DataRow always receives undefined for them.
      expect(row).toHaveTextContent('—')
    })
  })
})
