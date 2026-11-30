import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ViewAccountPage from '../page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams('id=7'),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

const LEAD = {
  id: 7,
  company_title: 'Acme',
  organization_type: { title: 'Corporation' },
  address: '1 Main St',
  city: 'Metropolis',
  state: 'NY',
  zip: '10001',
  email: 'acme@example.com',
  country: { id: 1, country_name: 'USA' },
  phone: '5550000001',
  mobile: '5550000002',
  lead_status: { title: 'active' },
  do_not_call: true,
  reward_point: 0,
  contacts: [{ first_name: 'Jane', last_name: 'Doe' }],
  associates: [{ user_id: 5, name: 'Assoc A' }],
  documents: [],
  created_at: '2026-01-01T00:00:00Z',
}

function mockFetchDefault(overrides?: (url: string) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string) => {
    const override = overrides?.(url)
    if (override) return override
    if (url.endsWith('/api/leads/7')) return Promise.resolve({ ok: true, json: async () => ({ data: LEAD }) })
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

function mockAuthValue(permissions: string[] = ['view-account.view', 'view-account.edit', 'view-meeting.view']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
    isLoading: false,
  })
}

describe('ViewAccountPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAuthValue()
    mockFetchDefault()
  })

  test('renders account details read-only', async () => {
    render(<ViewAccountPage />)

    expect(await screen.findByTestId('account-view-company_name')).toHaveTextContent('Acme')
    expect(screen.getByTestId('account-view-email')).toHaveTextContent('acme@example.com')
    expect(screen.getByTestId('account-view-phone')).toHaveTextContent('5550000001')
    expect(screen.getByTestId('account-view-lead_status')).toHaveTextContent('active')
    expect(screen.getByTestId('account-view-do_not_call')).toHaveTextContent('Yes')
    expect(screen.getByTestId('account-view-contact-0')).toHaveTextContent('Jane Doe')
    expect(screen.getByTestId('account-view-associate-5')).toHaveTextContent('Assoc A')
  })

  test('navigates to Edit page', async () => {
    render(<ViewAccountPage />)
    await screen.findByTestId('account-view-company_name')

    await userEvent.click(screen.getByTestId('account-view-edit'))
    expect(push).toHaveBeenCalledWith('/accounts/edit?id=7')
  })

  test('navigates to Meetings page', async () => {
    render(<ViewAccountPage />)
    await screen.findByTestId('account-view-company_name')

    await userEvent.click(screen.getByTestId('account-view-meetings'))
    expect(push).toHaveBeenCalledWith('/accounts/meetings?id=7')
  })

  test('hides Edit and Meetings actions without permission', async () => {
    mockAuthValue(['view-account.view'])
    render(<ViewAccountPage />)
    await screen.findByTestId('account-view-company_name')

    expect(screen.queryByTestId('account-view-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('account-view-meetings')).not.toBeInTheDocument()
  })

  test('shows a fetch error with Retry when the account fails to load', async () => {
    mockFetchDefault((url) => {
      if (url.endsWith('/api/leads/7')) return Promise.resolve({ ok: false, json: async () => ({ message: 'Account not found.' }) })
      return undefined
    })
    render(<ViewAccountPage />)

    expect(await screen.findByTestId('account-view-fetch-error')).toHaveTextContent('Account not found.')
  })

  test('back button navigates to the accounts list', async () => {
    render(<ViewAccountPage />)
    await screen.findByTestId('account-view-company_name')

    await userEvent.click(screen.getByText('Back to Accounts'))
    expect(push).toHaveBeenCalledWith('/accounts')
  })
})
