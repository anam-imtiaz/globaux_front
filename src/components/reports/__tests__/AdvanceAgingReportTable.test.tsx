import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AdvanceAgingReportTable, { type AdvanceAgingReportRow, type AdvanceAgingReportGroup } from '../AdvanceAgingReportTable'

const COLUMNS = [
  'Event ID', 'Added On', 'Start Date', 'End Date', 'Terms',
  'Program Name', 'Client', 'Property', 'Sales Contact', 'Sales Phone', 'Sales Email',
  'Program Revenue', 'Advance Placement Fee', 'Placement Fee Due',
]

function makeRow(overrides: Partial<AdvanceAgingReportRow> = {}): AdvanceAgingReportRow {
  return {
    first_name: 'Jane',
    last_name: 'Doe',
    event_id: 'EVT-001',
    added_on: '2026-01-05',
    start_date: '2026-02-01',
    end_date: '2026-02-10',
    program_term: 'Net 30',
    event_title: 'Spring Gala',
    client: 'Acme Corp',
    property: 'Grand Hyatt Dubai',
    sales_contact: 'John Smith',
    sales_phone: '555-1234',
    sales_email: 'john@example.com',
    program_revenue: 5000,
    advance_placement_fee: 750,
    placement_fee_due: 150,
    ...overrides,
  }
}

function makeGroup(overrides: Partial<AdvanceAgingReportGroup> = {}): AdvanceAgingReportGroup {
  return {
    name: 'Jane Doe',
    data: [makeRow()],
    ...overrides,
  }
}

describe('AdvanceAgingReportTable', () => {
  test('renders the results header with the total record count across groups', () => {
    render(<AdvanceAgingReportTable groups={[
      makeGroup({ name: 'Jane Doe', data: [makeRow(), makeRow({ event_id: 'EVT-002' })] }),
      makeGroup({ name: 'Bob Lee', data: [makeRow({ event_id: 'EVT-003' })] }),
    ]} loading={false} />)

    expect(screen.getByText('Advance Aging Report Results')).toBeInTheDocument()
    expect(screen.getByTestId('advance-aging-report-count')).toHaveTextContent('3 records')
  })

  test('does not show the record count while loading', () => {
    render(<AdvanceAgingReportTable groups={[]} loading={true} />)
    expect(screen.queryByTestId('advance-aging-report-count')).not.toBeInTheDocument()
  })

  test('renders exactly the 14 expected column headers, in order', () => {
    render(<AdvanceAgingReportTable groups={[makeGroup()]} loading={false} />)

    const headers = screen.getAllByRole('columnheader').map(h => h.textContent)
    expect(headers).toEqual(COLUMNS)
  })

  test('shows the empty state when there are no groups', () => {
    render(<AdvanceAgingReportTable groups={[]} loading={false} />)
    expect(screen.getByText('No records found for the selected criteria.')).toBeInTheDocument()
  })

  test('shows the empty state when groups contain no rows', () => {
    render(<AdvanceAgingReportTable groups={[makeGroup({ data: [] })]} loading={false} />)
    expect(screen.getByText('No records found for the selected criteria.')).toBeInTheDocument()
  })

  test('tolerates a non-array groups prop by rendering the empty state instead of throwing', () => {
    render(<AdvanceAgingReportTable groups={undefined as unknown as AdvanceAgingReportGroup[]} loading={false} />)
    expect(screen.getByText('No records found for the selected criteria.')).toBeInTheDocument()
  })

  test('shows 6 skeleton rows while loading, instead of data or the empty state', () => {
    render(<AdvanceAgingReportTable groups={[]} loading={true} />)

    expect(screen.queryByText('No records found for the selected criteria.')).not.toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(7) // 1 header row + 6 skeleton rows
  })

  test('renders a group header per associate with the row count', () => {
    render(<AdvanceAgingReportTable groups={[
      makeGroup({ name: 'Jane Doe', data: [makeRow(), makeRow({ event_id: 'EVT-002' })] }),
    ]} loading={false} />)

    const header = screen.getByTestId('advance-aging-report-group-0')
    expect(header).toHaveTextContent('Associate: Jane Doe')
    expect(header).toHaveTextContent('(2)')
  })

  test('renders row values, formatting currency fields', () => {
    render(<AdvanceAgingReportTable groups={[makeGroup()]} loading={false} />)

    const row = screen.getByTestId('advance-aging-report-row-0')
    expect(row).toHaveTextContent('EVT-001')
    expect(row).toHaveTextContent('$5,000.00')
    expect(row).toHaveTextContent('$750.00')
    expect(row).toHaveTextContent('$150.00')
  })

  test('falls back to an em dash for missing values', () => {
    render(<AdvanceAgingReportTable groups={[makeGroup({ data: [makeRow({ client: null, property: null, event_id: null })] })]} loading={false} />)
    const row = screen.getByTestId('advance-aging-report-row-0')
    expect(row).toHaveTextContent('—')
  })

  test('indexes rows sequentially across groups', () => {
    render(<AdvanceAgingReportTable groups={[
      makeGroup({ name: 'Jane Doe', data: [makeRow({ event_id: 'EVT-001' })] }),
      makeGroup({ name: 'Bob Lee', data: [makeRow({ event_id: 'EVT-002' })] }),
    ]} loading={false} />)

    expect(screen.getByTestId('advance-aging-report-row-0')).toHaveTextContent('EVT-001')
    expect(screen.getByTestId('advance-aging-report-row-1')).toHaveTextContent('EVT-002')
  })

  test('clicking a group header collapses its rows, and clicking again expands them', async () => {
    const user = userEvent.setup()
    render(<AdvanceAgingReportTable groups={[makeGroup({ name: 'Jane Doe', data: [makeRow({ event_id: 'EVT-001' })] })]} loading={false} />)

    expect(screen.getByTestId('advance-aging-report-row-0')).toBeInTheDocument()

    await user.click(screen.getByTestId('advance-aging-report-group-0'))
    expect(screen.queryByTestId('advance-aging-report-row-0')).not.toBeInTheDocument()

    await user.click(screen.getByTestId('advance-aging-report-group-0'))
    expect(screen.getByTestId('advance-aging-report-row-0')).toBeInTheDocument()
  })

  test('collapsing one group does not affect another', async () => {
    const user = userEvent.setup()
    render(<AdvanceAgingReportTable groups={[
      makeGroup({ name: 'Jane Doe', data: [makeRow({ event_id: 'EVT-001' })] }),
      makeGroup({ name: 'Bob Lee', data: [makeRow({ event_id: 'EVT-002' })] }),
    ]} loading={false} />)

    await user.click(screen.getByTestId('advance-aging-report-group-0'))

    expect(screen.queryByTestId('advance-aging-report-row-0')).not.toBeInTheDocument()
    expect(screen.getByTestId('advance-aging-report-row-1')).toHaveTextContent('EVT-002')
  })
})
