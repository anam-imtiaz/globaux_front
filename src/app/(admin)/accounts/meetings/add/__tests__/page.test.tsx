import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AddMeetingPage from '../page'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams('id=7'),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ hasPermission: () => true, isSuperAdmin: false, isLoading: false }),
}))

const MEETING_TYPES = [{ id: 1, title: 'Phone Call' }, { id: 2, title: 'Video Call' }]

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/lead-meetings/meeting-type-list')) return Promise.resolve({ ok: true, json: async () => ({ data: MEETING_TYPES }) })
    if (url.endsWith('/api/leads/7')) return Promise.resolve({ ok: true, json: async () => ({ data: { company_title: 'Acme' } }) })
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function pickToday(testId: string) {
  await userEvent.click(screen.getByTestId(testId))
  await userEvent.click(screen.getByTestId(`${testId}-today`))
}

describe('AddMeetingPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchDefault()
  })

  test('prefills the account name and defaults meeting type to the first option', async () => {
    render(<AddMeetingPage />)

    await waitFor(() => expect(screen.getByTestId('meeting-account_name')).toHaveValue('Acme'))
    expect(screen.getByTestId('meeting-type')).toHaveValue('1')
  })

  test('requires a start date & time before submitting', async () => {
    render(<AddMeetingPage />)
    await waitFor(() => expect(screen.getByTestId('meeting-type')).not.toBeDisabled())

    await userEvent.click(screen.getByTestId('meeting-submit'))

    expect(await screen.findByTestId('meeting-error')).toHaveTextContent('Start date & time is required.')
  })

  test('creates a meeting and navigates back to the meetings list', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/leads/7/meetings') && options?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ data: { id: 200 } }) })
      }
      return undefined
    })
    render(<AddMeetingPage />)
    await waitFor(() => expect(screen.getByTestId('meeting-type')).not.toBeDisabled())

    await pickToday('meeting-start_datetime')
    await userEvent.type(screen.getByTestId('meeting-notes'), 'Kickoff call')
    await userEvent.click(screen.getByTestId('meeting-submit'))

    await waitFor(() => expect(push).toHaveBeenCalledWith('/accounts/meetings?id=7'))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.endsWith('/api/leads/7/meetings') && o?.method === 'POST')
    const body = JSON.parse(call[1].body)
    expect(body.meeting_type_id).toBe(1)
    expect(body.notes).toBe('Kickoff call')
    expect(body.status).toBe('scheduled')
    expect(body.title).toContain('Phone Call')
  })

  test('shows the server error message when creation fails', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/leads/7/meetings') && options?.method === 'POST') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Meeting conflicts with another booking.' }) })
      }
      return undefined
    })
    render(<AddMeetingPage />)
    await waitFor(() => expect(screen.getByTestId('meeting-type')).not.toBeDisabled())
    await pickToday('meeting-start_datetime')

    await userEvent.click(screen.getByTestId('meeting-submit'))

    expect(await screen.findByTestId('meeting-error')).toHaveTextContent('Meeting conflicts with another booking.')
  })

  test('cancel navigates back to the meetings list', async () => {
    render(<AddMeetingPage />)
    await waitFor(() => expect(screen.getByTestId('meeting-type')).not.toBeDisabled())
    await userEvent.click(screen.getByTestId('meeting-cancel'))
    expect(push).toHaveBeenCalledWith('/accounts/meetings?id=7')
  })
})
