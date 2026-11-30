import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PickupForm, { type PickupBooking } from '../PickupForm'

const BOOKING: PickupBooking = {
  id: 7,
  title: 'Summit',
  status: 1,
  program_name: 'Summit Program',
  start_date: '2026-01-01',
  created_at: '2025-12-15T10:00:00.000000Z',
  end_date: '2026-01-10',
  sales_contact: 'Sal Es',
  sales_phone: '5550000001',
  sales_email: 'sal@example.com',
  accountant_contact: 'Ann Acct',
  accountant_phone: '5550000002',
  accountant_email: 'ann@example.com',
  advance_invoice: 'true',
  percent_fee: '10',
  booking_items: [{ revenue_type_id: 1, quantity: '2', contracted_rate: '100', commissionable_rate: '90' } as any],
  associate_items: [],
  documents: [],
  brand: { id: 1, title: 'Acme' },
  property: { id: 10, title: 'Acme Tower' },
  currency: { id: 1, currency_code: 'USD', currency_name: 'US Dollar' },
  company: { id: 1, title: 'CompanyA' },
}

const PICKUP_ITEMS = [
  { id: 100, event_id: 7, revenue_type_id: 1, quantity: '2', contracted_rate: '100', commissionable_rate: '90', revenue_type: { id: 1, title: 'Sponsorship' } },
]

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/event-revenue-detail-pickups')) return Promise.resolve({ ok: true, json: async () => ({ data: PICKUP_ITEMS }) })
    if (url.includes('/api/revenue-types')) return Promise.resolve({ ok: true, json: async () => ({ revenue_types: [{ id: 1, title: 'Sponsorship' }] }) })
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

describe('PickupForm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchDefault()
  })

  test('renders read-only booking info and loaded pickup items', async () => {
    render(<PickupForm booking={BOOKING} onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(screen.getByDisplayValue('Acme')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Acme Tower')).toBeInTheDocument()
    expect(await screen.findByText('Sponsorship')).toBeInTheDocument()
  })

  test('shows the booking creation date (not the program start) formatted in the read-only Booking Date field', async () => {
    render(<PickupForm booking={BOOKING} onSuccess={jest.fn()} onCancel={jest.fn()} />)

    const bookingDateInput = screen.getByText('Booking Date').parentElement!.querySelector('input')
    expect(bookingDateInput).toHaveValue('Dec 15, 2025')
  })

  test('restricts contracted rate and placement fee inputs to 2 decimal places while typing', async () => {
    render(<PickupForm booking={BOOKING} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await screen.findByText('Sponsorship')

    const feeInput = screen.getByText('Placement Fee').parentElement!.querySelector('input')!
    await userEvent.click(feeInput)
    await userEvent.clear(feeInput)
    await userEvent.type(feeInput, '12.3456')
    expect(feeInput).toHaveValue('12.34')
    expect(screen.queryByText('Enter a percentage between 0 and 100 (e.g. 15 for 15%)')).not.toBeInTheDocument()
    await userEvent.clear(feeInput)
    await userEvent.type(feeInput, '150')
    expect(screen.getByText('Enter a percentage between 0 and 100 (e.g. 15 for 15%)')).toBeInTheDocument()

    const rateInputs = screen.getAllByPlaceholderText('0.00')
    const contractedRateInput = rateInputs.find(el => el !== feeInput)!
    await userEvent.click(contractedRateInput)
    await userEvent.clear(contractedRateInput)
    await userEvent.type(contractedRateInput, '99.999')
    expect(contractedRateInput).toHaveValue('99.99')
  })

  test('rejects an invalid sales phone number on submit', async () => {
    render(<PickupForm booking={BOOKING} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await screen.findByText('Sponsorship')

    await userEvent.clear(screen.getByTestId('pickup-sales_phone'))
    await userEvent.type(screen.getByTestId('pickup-sales_phone'), 'abc')
    await userEvent.click(screen.getByTestId('pickup-submit'))

    expect(await screen.findByTestId('pickup-error')).toHaveTextContent('Please enter a valid Sales Phone number.')
  })

  test('rejects an invalid accountant email on submit', async () => {
    const { container } = render(<PickupForm booking={BOOKING} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await screen.findByText('Sponsorship')

    await userEvent.clear(screen.getByTestId('pickup-accountant_email'))
    await userEvent.type(screen.getByTestId('pickup-accountant_email'), 'not-an-email')
    // type="email" makes this HTML-invalid, so a real button click would be blocked by
    // native constraint validation before the JS handler runs — submit the form directly.
    fireEvent.submit(container.querySelector('form')!)

    expect(await screen.findByTestId('pickup-error')).toHaveTextContent('Please enter a valid Accountant Email address.')
  })

  test('rejects malformed CC email addresses on submit', async () => {
    render(<PickupForm booking={BOOKING} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await screen.findByText('Sponsorship')

    await userEvent.type(screen.getByTestId('pickup-cc_email'), 'not-an-email, also-bad')
    await userEvent.click(screen.getByTestId('pickup-submit'))

    expect(await screen.findByTestId('pickup-error')).toHaveTextContent('Please enter valid, comma-separated CC Email addresses.')
  })

  test('submits pickup updates as JSON when no files are attached', async () => {
    const onSuccess = jest.fn()
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/events/7/pickup') && options?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return undefined
    })
    render(<PickupForm booking={BOOKING} onSuccess={onSuccess} onCancel={jest.fn()} />)
    await screen.findByText('Sponsorship')

    await userEvent.click(screen.getByTestId('pickup-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalled())
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.endsWith('/api/events/7/pickup') && o?.method === 'POST')
    expect(call[1].body).not.toBeInstanceOf(FormData)
    const body = JSON.parse(call[1].body)
    expect(body.booking_items).toEqual([{ book_item: 1, quantity: 2, contracted_rate: 100, commissionable_rate: 90 }])
  })

  test('shows the server error message when the save fails', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/events/7/pickup') && options?.method === 'POST') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Pickup already recorded.' }) })
      }
      return undefined
    })
    render(<PickupForm booking={BOOKING} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await screen.findByText('Sponsorship')

    await userEvent.click(screen.getByTestId('pickup-submit'))

    expect(await screen.findByTestId('pickup-error')).toHaveTextContent('Pickup already recorded.')
  })

  test('shows a fetch error when pickup items fail to load', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/event-revenue-detail-pickups')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load pickup items.' }) })
      }
      return undefined
    })
    render(<PickupForm booking={BOOKING} onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(await screen.findByText('Failed to load pickup items.')).toBeInTheDocument()
  })

  test('calls onCancel when Cancel is clicked', async () => {
    const onCancel = jest.fn()
    render(<PickupForm booking={BOOKING} onSuccess={jest.fn()} onCancel={onCancel} />)
    await screen.findByText('Sponsorship')
    await userEvent.click(screen.getByTestId('pickup-cancel'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
