import { render, screen, within } from '@testing-library/react'
import AgingReportTable, { type AgingReportGroup, type AgingReportRow } from '../AgingReportTable'

const COLUMNS = [
  'Booking ID', 'Booking Date', 'Start Date', 'End Date', 'Terms',
  'Program Name', 'Client', 'Property', 'Sales Contact', 'Phone', 'Email',
  'Fee %', 'Program Revenue', 'Placement Fee', 'Fee Received', 'Outstanding Fee', 'Team %',
]

function makeRow(overrides: Partial<AgingReportRow> = {}): AgingReportRow {
  return {
    id: 'BK-001',
    added_on: '05/Jan/26',
    start_date: '01/Feb/26',
    end_date: '10/Feb/26',
    program_term: 'Net 30',
    event_title: 'Spring Gala',
    client: 'Acme Corp',
    property: 'Grand Hyatt Dubai',
    sales_contact: 'John Smith',
    sales_phone: '555-1234',
    sales_email: 'john@example.com',
    percent_fee: 15,
    program_revenue: 5000,
    placement_fee: 750,
    placement_fee_received: 600,
    placement_fee_outstanding: 150,
    team_percentage: 5,
    ...overrides,
  }
}

function makeGroup(overrides: Partial<AgingReportGroup> = {}): AgingReportGroup {
  return { name: 'Jane Doe', data: [makeRow()], ...overrides }
}

describe('AgingReportTable', () => {
  test('renders the results header with total record and associate counts', () => {
    render(<AgingReportTable groups={[makeGroup(), makeGroup({ name: 'Bob Lee', data: [makeRow({ id: 'BK-002' })] })]} loading={false} />)

    expect(screen.getByText('Aging Report Results')).toBeInTheDocument()
    expect(screen.getByTestId('aging-report-count')).toHaveTextContent('2 records · 2 associates')
  })

  test('does not show the record count while loading', () => {
    render(<AgingReportTable groups={[]} loading={true} />)
    expect(screen.queryByTestId('aging-report-count')).not.toBeInTheDocument()
  })

  test('renders exactly the 17 expected column headers, in order', () => {
    render(<AgingReportTable groups={[makeGroup()]} loading={false} />)

    const headers = screen.getAllByRole('columnheader').map(h => h.textContent)
    expect(headers).toEqual(COLUMNS)
  })

  test('shows the empty state when there are no groups', () => {
    render(<AgingReportTable groups={[]} loading={false} />)
    expect(screen.getByText('No records found for the selected criteria.')).toBeInTheDocument()
  })

  test('shows 6 skeleton rows while loading, instead of data or the empty state', () => {
    render(<AgingReportTable groups={[]} loading={true} />)

    expect(screen.queryByText('No records found for the selected criteria.')).not.toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(7) // 1 header row + 6 skeleton rows
  })

  test('renders an associate group header with the associate name', () => {
    render(<AgingReportTable groups={[makeGroup({ name: 'Jane Doe' })]} loading={false} />)
    expect(screen.getByText('Jane Doe')).toBeInTheDocument()
  })

  test('renders row values, formatting currency/percent fields and falling back to em dash for missing values', () => {
    render(<AgingReportTable groups={[makeGroup({ data: [makeRow({ client: null, property: null })] })]} loading={false} />)

    const row = screen.getByTestId('aging-report-row-0')
    expect(row).toHaveTextContent('BK-001')
    expect(row).toHaveTextContent('$5,000.00')
    expect(row).toHaveTextContent('15%')
    expect(row).toHaveTextContent('$750.00')
    expect(row).toHaveTextContent('$150.00')
    expect(row).toHaveTextContent('—') // client and property are null
  })

  test('numbers each row sequentially across multiple associate groups', () => {
    render(<AgingReportTable
      groups={[
        makeGroup({ name: 'Jane Doe', data: [makeRow({ id: 'BK-001' }), makeRow({ id: 'BK-002' })] }),
        makeGroup({ name: 'Bob Lee', data: [makeRow({ id: 'BK-003' })] }),
      ]}
      loading={false}
    />)

    expect(screen.getByTestId('aging-report-row-0')).toHaveTextContent('BK-001')
    expect(screen.getByTestId('aging-report-row-1')).toHaveTextContent('BK-002')
    expect(screen.getByTestId('aging-report-row-2')).toHaveTextContent('BK-003')
  })

  test('renders a per-associate subtotal and an overall grand total of outstanding fees', () => {
    render(<AgingReportTable
      groups={[
        makeGroup({ name: 'Jane Doe', data: [makeRow({ placement_fee_outstanding: 100 }), makeRow({ placement_fee_outstanding: 50 })] }),
        makeGroup({ name: 'Bob Lee', data: [makeRow({ placement_fee_outstanding: 25 })] }),
      ]}
      loading={false}
    />)

    expect(screen.getAllByText('Subtotal — Outstanding')).toHaveLength(2)
    expect(screen.getByText('Grand Total — Outstanding')).toBeInTheDocument()
    // Jane Doe subtotal (150) appears once; grand total (175) appears once.
    expect(screen.getAllByText('$150.00')).toHaveLength(1)
    expect(screen.getByText('$175.00')).toBeInTheDocument()
  })

  test('parses DD/Mon/YY dates into a human-readable format', () => {
    render(<AgingReportTable groups={[makeGroup({ data: [makeRow({ added_on: '05/Jan/26' })] })]} loading={false} />)
    expect(screen.getByTestId('aging-report-row-0')).toHaveTextContent('Jan 5, 2026')
  })

  test('falls back to an em dash for a null date', () => {
    render(<AgingReportTable groups={[makeGroup({ data: [makeRow({ start_date: null })] })]} loading={false} />)
    const row = screen.getByTestId('aging-report-row-0')
    within(row).getAllByText('—')
  })
})
