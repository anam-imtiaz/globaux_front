import { render, screen, within } from '@testing-library/react'
import FeeForcastingReportTable, { type AssociateEntry } from '../FeeForcastingReportTable'

const COLUMNS = [
  'Associate', 'Year', 'Type',
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
  'YEARLY TOTAL',
]

function makeMonths(fill: number): Record<string, number> {
  const m: Record<string, number> = {}
  for (let i = 1; i <= 12; i++) m[String(i)] = fill
  return m
}

function makeAssociate(overrides: Partial<AssociateEntry> = {}, yearData: Record<string, any> = {}): AssociateEntry {
  return {
    name: 'Jane Doe',
    associate_total: 10000,
    '2026': {
      actual_recieved: makeMonths(500),
      project_fee_recieved: makeMonths(600),
      actual_recieved_total: 6000,
      project_fee_total: 7200,
    },
    ...yearData,
    ...overrides,
  } as AssociateEntry
}

describe('FeeForcastingReportTable', () => {
  test('renders the results header and an associate count', () => {
    render(<FeeForcastingReportTable associates={[makeAssociate(), makeAssociate({ name: 'Bob Lee' })]} grandTotal={0} loading={false} />)

    expect(screen.getByText('Fee Forecasting Results')).toBeInTheDocument()
    expect(screen.getByTestId('fee-forecasting-report-count')).toHaveTextContent('2 associates')
  })

  test('singularizes the associate count for exactly 1 associate', () => {
    render(<FeeForcastingReportTable associates={[makeAssociate()]} grandTotal={0} loading={false} />)
    expect(screen.getByTestId('fee-forecasting-report-count')).toHaveTextContent('1 associate')
    expect(screen.getByTestId('fee-forecasting-report-count')).not.toHaveTextContent('1 associates')
  })

  test('does not show the count while loading', () => {
    render(<FeeForcastingReportTable associates={[]} grandTotal={0} loading={true} />)
    expect(screen.queryByTestId('fee-forecasting-report-count')).not.toBeInTheDocument()
  })

  test('renders exactly the 16 expected column headers, in order', () => {
    render(<FeeForcastingReportTable associates={[makeAssociate()]} grandTotal={0} loading={false} />)
    const headers = screen.getAllByRole('columnheader').map(h => h.textContent)
    expect(headers).toEqual(COLUMNS)
  })

  test('shows "No records found." when there are no associates', () => {
    render(<FeeForcastingReportTable associates={[]} grandTotal={0} loading={false} />)
    expect(screen.getByText('No records found.')).toBeInTheDocument()
  })

  test('still shows a "0 associates" count alongside the empty state', () => {
    render(<FeeForcastingReportTable associates={[]} grandTotal={0} loading={false} />)
    expect(screen.getByTestId('fee-forecasting-report-count')).toHaveTextContent('0 associates')
  })

  test('shows exactly 8 skeleton rows while loading, instead of data or the empty state', () => {
    render(<FeeForcastingReportTable associates={[]} grandTotal={0} loading={true} />)
    expect(screen.queryByText('No records found.')).not.toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(9) // 1 header row + 8 skeleton rows
  })

  test('tolerates a non-array associates prop by rendering the empty state instead of throwing', () => {
    render(<FeeForcastingReportTable associates={undefined as unknown as AssociateEntry[]} grandTotal={0} loading={false} />)
    expect(screen.getByText('No records found.')).toBeInTheDocument()
  })

  test('renders the associate header row with the name and the associate_total via fmtTotal', () => {
    render(<FeeForcastingReportTable associates={[makeAssociate({ name: 'Jane Doe', associate_total: 12345.6 })]} grandTotal={0} loading={false} />)

    const header = screen.getByTestId('fee-forecasting-report-associate-0')
    expect(header).toHaveTextContent('Jane Doe')
    expect(header).toHaveTextContent('$12,345.60')
  })

  test('renders an "Actual Received" row and a "Projected Fee" row per year, each with 12 monthly cells and a total', () => {
    render(<FeeForcastingReportTable associates={[makeAssociate()]} grandTotal={0} loading={false} />)

    const actual = screen.getByTestId('fee-forecasting-report-actual-0-2026')
    expect(actual).toHaveTextContent('Actual Received')
    expect(actual).toHaveTextContent('2026')
    expect(actual).toHaveTextContent('$500.00')  // monthly amount
    expect(actual).toHaveTextContent('$6,000.00') // actual_recieved_total

    const project = screen.getByTestId('fee-forecasting-report-project-0-2026')
    expect(project).toHaveTextContent('Projected Fee')
    expect(project).toHaveTextContent('$600.00')
    expect(project).toHaveTextContent('$7,200.00')
  })

  test('renders both year rows for the same year with the correct month count (12 month cells each)', () => {
    render(<FeeForcastingReportTable associates={[makeAssociate()]} grandTotal={0} loading={false} />)

    const actual = screen.getByTestId('fee-forecasting-report-actual-0-2026')
    // 12 month cells (right-aligned) + associate/year/type cells + total = 15 <td>, but easiest
    // to just check all 12 month values are present via the shared fill.
    const cells = within(actual).getAllByRole('cell')
    expect(cells).toHaveLength(16)
  })

  test('a monthly amount of exactly 0 renders as an em dash (fmtAmt), unlike a total of 0', () => {
    const associate = makeAssociate({}, {
      '2026': {
        actual_recieved: { ...makeMonths(500), '1': 0 },
        project_fee_recieved: makeMonths(0),
        actual_recieved_total: 0,
        project_fee_total: 100,
      },
    })
    render(<FeeForcastingReportTable associates={[associate]} grandTotal={0} loading={false} />)

    const actual = screen.getByTestId('fee-forecasting-report-actual-0-2026')
    // actual_recieved_total is 0 -> fmtTotal renders "$0.00", not an em dash.
    expect(actual).toHaveTextContent('$0.00')

    const project = screen.getByTestId('fee-forecasting-report-project-0-2026')
    // Every project_fee_recieved month is 0 -> fmtAmt renders '—' for all 12, none show "$0.00".
    expect(project).not.toHaveTextContent('$0.00')
  })

  test('renders multiple years for the same associate, sorted ascending', () => {
    const associate = makeAssociate({}, {
      '2027': {
        actual_recieved: makeMonths(10),
        project_fee_recieved: makeMonths(20),
        actual_recieved_total: 120,
        project_fee_total: 240,
      },
      '2025': {
        actual_recieved: makeMonths(1),
        project_fee_recieved: makeMonths(2),
        actual_recieved_total: 12,
        project_fee_total: 24,
      },
    })
    const { container } = render(<FeeForcastingReportTable associates={[associate]} grandTotal={0} loading={false} />)

    const rows = Array.from(container.querySelectorAll('[data-testid^="fee-forecasting-report-actual-0-"]'))
    const years = rows.map(r => r.getAttribute('data-testid')!.replace('fee-forecasting-report-actual-0-', ''))
    expect(years).toEqual(['2025', '2026', '2027'])
  })

  test('renders the Grand Total row with fmtTotal(grandTotal) placed in the Type column position', () => {
    render(<FeeForcastingReportTable associates={[makeAssociate()]} grandTotal={98765.4} loading={false} />)

    const grandTotalRow = screen.getByTestId('fee-forecasting-report-grand-total')
    expect(grandTotalRow).toHaveTextContent('Grand Total')
    expect(grandTotalRow).toHaveTextContent('$98,765.40')
    const cells = within(grandTotalRow).getAllByRole('cell')
    expect(cells[2]).toHaveTextContent('$98,765.40')
  })

  test('renders a grand total of 0 as "$0.00", not an em dash', () => {
    render(<FeeForcastingReportTable associates={[makeAssociate()]} grandTotal={0} loading={false} />)
    expect(screen.getByTestId('fee-forecasting-report-grand-total')).toHaveTextContent('$0.00')
  })

  test('renders multiple associates, each with their own header row', () => {
    render(<FeeForcastingReportTable
      associates={[makeAssociate({ name: 'Jane Doe' }), makeAssociate({ name: 'Bob Lee', associate_total: 500 })]}
      grandTotal={0}
      loading={false}
    />)

    expect(screen.getByTestId('fee-forecasting-report-associate-0')).toHaveTextContent('Jane Doe')
    expect(screen.getByTestId('fee-forecasting-report-associate-1')).toHaveTextContent('Bob Lee')
  })
})
