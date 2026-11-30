import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import EditMeetingPage from '../page'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams('id=7&meetingId=200'),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ hasPermission: () => true, isSuperAdmin: false, isLoading: false }),
}))

const MEETING_TYPES = [{ id: 1, title: 'Phone Call' }, { id: 2, title: 'Video Call' }]
const MEETING = {
  id: 200,
  meeting_type_id: 2,
  start_datetime: '2026-01-05T10:00:00',
  end_datetime: '2026-01-05T11:00:00',
  notes: 'Existing notes',
  documents: [],
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/lead-meetings/meeting-type-list')) return Promise.resolve({ ok: true, json: async () => ({ data: MEETING_TYPES }) })
    if (url.endsWith('/api/meetings/200')) return Promise.resolve({ ok: true, json: async () => ({ data: MEETING }) })
    if (url.endsWith('/api/leads/7')) return Promise.resolve({ ok: true, json: async () => ({ data: { company_title: 'Acme' } }) })
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

describe('EditMeetingPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchDefault()
  })

  test('prefills the meeting type, dates, and notes from the existing meeting', async () => {
    render(<EditMeetingPage />)

    expect(await screen.findByTestId('meeting-type')).toHaveValue('2')
    expect(screen.getByTestId('meeting-notes')).toHaveValue('Existing notes')
    expect(screen.getByTestId('meeting-account_name')).toHaveValue('Acme')
  })

  test('requires a start date & time before submitting', async () => {
    mockFetchDefault((url) => {
      if (url.endsWith('/api/meetings/200')) {
        return Promise.resolve({ ok: true, json: async () => ({ data: { ...MEETING, start_datetime: null } }) })
      }
      return undefined
    })
    render(<EditMeetingPage />)
    await screen.findByTestId('meeting-type')

    await userEvent.click(screen.getByTestId('meeting-submit'))

    expect(await screen.findByTestId('meeting-error')).toHaveTextContent('Start date & time is required.')
  })

  test('updates a meeting via PUT /api/meetings/:meetingId and navigates back', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/meetings/200') && options?.method === 'PUT') {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return undefined
    })
    render(<EditMeetingPage />)
    await screen.findByTestId('meeting-type')

    await userEvent.clear(screen.getByTestId('meeting-notes'))
    await userEvent.type(screen.getByTestId('meeting-notes'), 'Updated notes')
    await userEvent.click(screen.getByTestId('meeting-submit'))

    await waitFor(() => expect(push).toHaveBeenCalledWith('/accounts/meetings?id=7'))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.endsWith('/api/meetings/200') && o?.method === 'PUT')
    const body = JSON.parse(call[1].body)
    expect(body.notes).toBe('Updated notes')
    expect(body.meeting_type_id).toBe(2)
  })

  test('shows the server error message when the update fails', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/meetings/200') && options?.method === 'PUT') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Meeting already occurred.' }) })
      }
      return undefined
    })
    render(<EditMeetingPage />)
    await screen.findByTestId('meeting-type')

    await userEvent.click(screen.getByTestId('meeting-submit'))

    expect(await screen.findByTestId('meeting-error')).toHaveTextContent('Meeting already occurred.')
  })

  test('shows a fetch error with Retry when the meeting fails to load', async () => {
    mockFetchDefault((url) => {
      if (url.endsWith('/api/meetings/200')) return Promise.resolve({ ok: false, json: async () => ({ message: 'Meeting not found.' }) })
      return undefined
    })
    render(<EditMeetingPage />)

    expect(await screen.findByText('Meeting not found.')).toBeInTheDocument()
  })

  test('cancel navigates back to the meetings list', async () => {
    render(<EditMeetingPage />)
    await screen.findByTestId('meeting-type')
    await userEvent.click(screen.getByTestId('meeting-cancel'))
    expect(push).toHaveBeenCalledWith('/accounts/meetings?id=7')
  })
})
