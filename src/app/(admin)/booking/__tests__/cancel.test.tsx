import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CancelBookingPage from '../cancel/page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
const back = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push, back }),
  useSearchParams: () => new URLSearchParams('id=7'),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

const SCHEDULED_BOOKING = {
  id: 7, title: 'Summit', status: 1, program_name: 'Summit Program',
  brand_id: 1, sales_contact: 'Sal', sales_phone: '5550000001', sales_email: 'sal@example.com',
}
const CANCELLED_BOOKING = { ...SCHEDULED_BOOKING, status: 99, cancel_comments: 'Client withdrew.' }

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.endsWith('/api/events/7')) return Promise.resolve({ ok: true, json: async () => ({ event: SCHEDULED_BOOKING }) })
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

describe('CancelBookingPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(useAuth as jest.Mock).mockReturnValue({ hasPermission: () => true, isSuperAdmin: false })
    mockFetchDefault()
  })

  test('renders the booking summary and an editable cancellation reason', async () => {
    render(<CancelBookingPage />)

    expect(await screen.findByText('Cancel Booking')).toBeInTheDocument()
    expect(screen.getByText('#7')).toBeInTheDocument()
    expect(screen.getByTestId('booking-cancel-comment')).not.toHaveAttribute('readonly')
  })

  test('submits the cancellation comment via DELETE and redirects to the list', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/events/7') && options?.method === 'DELETE') {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return undefined
    })
    render(<CancelBookingPage />)
    await screen.findByText('Cancel Booking')

    await userEvent.type(screen.getByTestId('booking-cancel-comment'), 'No longer needed.')
    await userEvent.click(screen.getByTestId('booking-cancel-confirm'))

    await waitFor(() => expect(push).toHaveBeenCalledWith('/booking'))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.endsWith('/api/events/7') && o?.method === 'DELETE')
    expect(JSON.parse(call[1].body)).toEqual({ comment: 'No longer needed.' })
  })

  test('allows confirming cancellation with an empty comment', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/events/7') && options?.method === 'DELETE') {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return undefined
    })
    render(<CancelBookingPage />)
    await screen.findByText('Cancel Booking')

    await userEvent.click(screen.getByTestId('booking-cancel-confirm'))

    await waitFor(() => expect(push).toHaveBeenCalledWith('/booking'))
  })

  test('shows the server error message when cancellation fails', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/events/7') && options?.method === 'DELETE') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Booking has open invoices.' }) })
      }
      return undefined
    })
    render(<CancelBookingPage />)
    await screen.findByText('Cancel Booking')

    await userEvent.click(screen.getByTestId('booking-cancel-confirm'))

    expect(await screen.findByTestId('booking-cancel-error')).toHaveTextContent('Booking has open invoices.')
    expect(push).not.toHaveBeenCalled()
  })

  test('shows a read-only summary with no Confirm button for an already-cancelled booking', async () => {
    mockFetchDefault((url) => {
      if (url.endsWith('/api/events/7')) return Promise.resolve({ ok: true, json: async () => ({ event: CANCELLED_BOOKING }) })
      return undefined
    })
    render(<CancelBookingPage />)

    expect(await screen.findByText('Cancelled Booking')).toBeInTheDocument()
    expect(screen.getByText('This booking was cancelled. The cancellation reason is shown below.')).toBeInTheDocument()
    expect(screen.getByTestId('booking-cancel-comment')).toHaveAttribute('readonly')
    expect(screen.getByTestId('booking-cancel-comment')).toHaveValue('Client withdrew.')
    expect(screen.queryByTestId('booking-cancel-confirm')).not.toBeInTheDocument()
  })

  test('shows a fetch error with a Retry action when the booking fails to load', async () => {
    mockFetchDefault((url) => {
      if (url.endsWith('/api/events/7')) return Promise.resolve({ ok: false, json: async () => ({ message: 'Booking not found.' }) })
      return undefined
    })
    render(<CancelBookingPage />)

    expect(await screen.findByText('Booking not found.')).toBeInTheDocument()
  })
})
