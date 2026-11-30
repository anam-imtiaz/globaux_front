import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AccountUpdateForm, { type AccountUpdateBooking } from '../AccountUpdateForm'

const BOOKING: AccountUpdateBooking = {
  id: 7,
  title: 'Summit',
  status: 1,
  program_name: 'Summit Program',
  start_date: '2026-01-01',
  end_date: '2026-01-10',
  percent_fee: '10',
  booking_items: [{ revenue_type_id: 1, quantity: '2', contracted_rate: '100', commissionable_rate: '90', revenue_type: { title: 'Sponsorship' } } as any],
  brand: { id: 1, title: 'Acme' },
  property: { id: 10, title: 'Acme Tower' },
  currency: { id: 1, currency_code: 'USD', currency_name: 'US Dollar' },
  company: { id: 1, title: 'CompanyA' },
} as any

const ENTRIES = [
  { id: 500, payment_type: 'Fee', amount_received: 50, comments: 'First installment', created_at: '2026-01-02' },
]

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/get-amount')) return Promise.resolve({ ok: true, json: async () => ({ account_details: ENTRIES }) })
    if (url.includes('/api/countries')) return Promise.resolve({ ok: true, json: async () => ({ countries: [] }) })
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

describe('AccountUpdateForm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchDefault()
  })

  test('renders read-only booking details and loaded account entries', async () => {
    render(<AccountUpdateForm booking={BOOKING} onCancel={jest.fn()} />)

    expect(screen.getByDisplayValue('Acme')).toBeInTheDocument()
    expect(await screen.findByText('First installment')).toBeInTheDocument()
    expect(screen.getAllByText('50.00').length).toBeGreaterThan(0)
  })

  test('submits a new account entry and clears the form on success', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/events/7/update-amount') && options?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return undefined
    })
    render(<AccountUpdateForm booking={BOOKING} onCancel={jest.fn()} />)
    await screen.findByText('First installment')

    await userEvent.type(screen.getByTestId('account-update-amount_received'), '25')
    await userEvent.selectOptions(screen.getByTestId('account-update-payment_type'), 'Advance')
    await userEvent.type(screen.getByTestId('account-update-comments'), 'Second installment')
    await userEvent.click(screen.getByTestId('account-update-submit'))

    await waitFor(() => expect(screen.getByTestId('account-update-amount_received')).toHaveValue(null))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.endsWith('/api/events/7/update-amount') && o?.method === 'POST')
    expect(JSON.parse(call[1].body)).toEqual({ amount_received: 25, payment_type: 'Advance', comments: 'Second installment' })
  })

  test('shows the server error message when saving an entry fails', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/events/7/update-amount') && options?.method === 'POST') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Amount exceeds balance due.' }) })
      }
      return undefined
    })
    render(<AccountUpdateForm booking={BOOKING} onCancel={jest.fn()} />)
    await screen.findByText('First installment')

    await userEvent.click(screen.getByTestId('account-update-submit'))

    expect(await screen.findByTestId('account-update-error')).toHaveTextContent('Amount exceeds balance due.')
  })

  test('deletes an entry and refetches the list', async () => {
    let getAmountCalls = 0
    mockFetchDefault((url, options) => {
      if (url.includes('/get-amount')) {
        getAmountCalls += 1
        return Promise.resolve({ ok: true, json: async () => ({ account_details: getAmountCalls === 1 ? ENTRIES : [] }) })
      }
      if (url.endsWith('/api/events/7/update-amount/500') && options?.method === 'DELETE') {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return undefined
    })
    render(<AccountUpdateForm booking={BOOKING} onCancel={jest.fn()} />)
    await screen.findByText('First installment')

    await userEvent.click(screen.getByTestId('account-update-entry-500-delete'))

    await waitFor(() => expect(screen.queryByText('First installment')).not.toBeInTheDocument())
    expect(screen.getByText('No account entries yet.')).toBeInTheDocument()
  })

  test('shows a fetch error with Retry when entries fail to load', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/get-amount')) return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load account entries (500).' }) })
      return undefined
    })
    render(<AccountUpdateForm booking={BOOKING} onCancel={jest.fn()} />)

    expect(await screen.findByText('Failed to load account entries (500).')).toBeInTheDocument()
  })

  test('calls onCancel when "Back to Bookings" is clicked', async () => {
    const onCancel = jest.fn()
    render(<AccountUpdateForm booking={BOOKING} onCancel={onCancel} />)
    await screen.findByText('First installment')
    await userEvent.click(screen.getByText('Back to Bookings'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
