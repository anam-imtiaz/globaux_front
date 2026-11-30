import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ViewMeetingsPage from '../page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams('id=7'),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

const MEETINGS = [
  { id: 100, meeting_type: { title: 'Phone Call' }, notes: 'Discuss renewal', updated_at: '2026-01-05' },
]

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.endsWith('/api/leads/7/meetings')) return Promise.resolve({ ok: true, json: async () => ({ data: MEETINGS }) })
    if (url.endsWith('/api/leads/7')) return Promise.resolve({ ok: true, json: async () => ({ data: { company_title: 'Acme' } }) })
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

describe('ViewMeetingsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(useAuth as jest.Mock).mockReturnValue({ hasPermission: () => true, isSuperAdmin: false })
    mockFetchDefault()
  })

  test('renders meetings for the account', async () => {
    render(<ViewMeetingsPage />)

    expect(await screen.findByTestId('meeting-row-100')).toBeInTheDocument()
    expect(screen.getByText('Phone Call')).toBeInTheDocument()
    expect(screen.getByText('Discuss renewal')).toBeInTheDocument()
    expect(screen.getAllByText('Acme').length).toBeGreaterThan(0)
  })

  test('shows an empty state when there are no meetings', async () => {
    mockFetchDefault((url) => {
      if (url.endsWith('/api/leads/7/meetings')) return Promise.resolve({ ok: true, json: async () => ({ data: [] }) })
      return undefined
    })
    render(<ViewMeetingsPage />)

    expect(await screen.findByText('No meetings yet')).toBeInTheDocument()
  })

  test('shows a fetch error with a working Retry button', async () => {
    mockFetchDefault((url) => {
      if (url.endsWith('/api/leads/7/meetings')) return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load meetings.' }) })
      return undefined
    })
    render(<ViewMeetingsPage />)

    expect(await screen.findByTestId('meetings-fetch-error')).toHaveTextContent('Failed to load meetings.')

    mockFetchDefault()
    await userEvent.click(screen.getByTestId('meetings-fetch-retry'))

    expect(await screen.findByTestId('meeting-row-100')).toBeInTheDocument()
  })

  test('navigates to the edit page for a meeting', async () => {
    render(<ViewMeetingsPage />)
    await screen.findByTestId('meeting-row-100')

    await userEvent.click(screen.getByTestId('meeting-row-100-edit'))
    expect(push).toHaveBeenCalledWith('/accounts/meetings/edit?id=7&meetingId=100')
  })

  test('deletes a meeting after confirming, using the flat /api/meetings/:id endpoint', async () => {
    render(<ViewMeetingsPage />)
    await screen.findByTestId('meeting-row-100')

    await userEvent.click(screen.getByTestId('meeting-row-100-delete'))
    expect(screen.getByText('Delete Meeting')).toBeInTheDocument()

    let deleteUrl = ''
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') { deleteUrl = url; return Promise.resolve({ ok: true, json: async () => ({}) }) }
      return undefined
    })
    await userEvent.click(screen.getByTestId('meeting-delete-confirm'))

    await waitFor(() => expect(screen.queryByTestId('meeting-row-100')).not.toBeInTheDocument())
    expect(deleteUrl).toContain('/api/meetings/100')
  })

  test('shows a delete error and keeps the dialog open on failure', async () => {
    render(<ViewMeetingsPage />)
    await screen.findByTestId('meeting-row-100')
    await userEvent.click(screen.getByTestId('meeting-row-100-delete'))

    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') return Promise.resolve({ ok: false, json: async () => ({ message: 'Meeting is locked.' }) })
      return undefined
    })
    await userEvent.click(screen.getByTestId('meeting-delete-confirm'))

    expect(await screen.findByTestId('meeting-delete-error')).toHaveTextContent('Meeting is locked.')
    expect(screen.getByText('Delete Meeting')).toBeInTheDocument()
  })

  test('cancelling the delete dialog leaves the meeting in place', async () => {
    render(<ViewMeetingsPage />)
    await screen.findByTestId('meeting-row-100')
    await userEvent.click(screen.getByTestId('meeting-row-100-delete'))
    await userEvent.click(screen.getByTestId('meeting-delete-cancel'))

    expect(screen.queryByText('Delete Meeting')).not.toBeInTheDocument()
    expect(screen.getByTestId('meeting-row-100')).toBeInTheDocument()
  })
})
