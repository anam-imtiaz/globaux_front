import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import EditAccountPage from '../page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams('id=7'),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

const ASSOCIATES = [{ id: 5, first_name: 'Assoc', last_name: 'A' }]
const COUNTRIES = [{ id: 1, country_name: 'USA' }]
const ORG_TYPES = ['Corporation']
const LEAD_STATUSES = ['active', 'prospect']
const LEAD = {
  id: 7,
  company_title: 'Acme',
  organization_type: { title: 'Corporation' },
  address: '1 Main St',
  city: 'Metropolis',
  state: 'NY',
  zip: '10001',
  email: 'acme@example.com',
  country_id: 1,
  phone: '5550000001',
  mobile: '5550000002',
  lead_status: { title: 'active' },
  do_not_call: true,
  reward_point: 0,
  contacts: [{ first_name: 'Jane', last_name: 'Doe' }],
  associates: [{ user_id: 5 }],
  documents: [],
  created_at: '2026-01-01T00:00:00Z',
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.endsWith('/api/leads/7')) return Promise.resolve({ ok: true, json: async () => ({ data: LEAD }) })
    if (url.includes('/api/users')) return Promise.resolve({ ok: true, json: async () => ({ users: ASSOCIATES }) })
    if (url.includes('/api/countries')) return Promise.resolve({ ok: true, json: async () => ({ countries: COUNTRIES }) })
    if (url.includes('/api/leads/organization-type-list')) return Promise.resolve({ ok: true, json: async () => ({ data: ORG_TYPES }) })
    if (url.includes('/api/lead-statuses')) return Promise.resolve({ ok: true, json: async () => ({ data: LEAD_STATUSES }) })
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

function mockAuthValue(permissions: string[] = ['view-account.view', 'view-account.edit']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
  })
}

describe('EditAccountPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAuthValue()
    mockFetchDefault()
  })

  test('prefills fields from the existing account', async () => {
    render(<EditAccountPage />)

    expect(await screen.findByTestId('account-company_name')).toHaveValue('Acme')
    expect(screen.getByTestId('account-company_name')).toHaveAttribute('readonly')
    expect(screen.getByTestId('account-address')).toHaveValue('1 Main St')
    expect(screen.getByTestId('account-email')).toHaveValue('acme@example.com')
    expect(screen.getByTestId('account-phone')).toHaveValue('5550000001')
    expect(screen.getByTestId('account-lead_status')).toHaveValue('active')
    expect(screen.getByTestId('account-do_not_call')).toBeChecked()
    expect(screen.getByTestId('account-associate-5')).toBeChecked()
    expect(screen.getByTestId(/^account-contact-.*-first_name$/)).toHaveValue('Jane')
  })

  test('requires a Lead Status to be selected (HTML-required, unlike the add form)', async () => {
    render(<EditAccountPage />)
    await screen.findByTestId('account-company_name')

    expect(screen.getByTestId('account-lead_status')).toBeRequired()
  })

  test('rejects an invalid email on submit', async () => {
    const { container } = render(<EditAccountPage />)
    await screen.findByTestId('account-company_name')

    await userEvent.clear(screen.getByTestId('account-email'))
    await userEvent.type(screen.getByTestId('account-email'), 'not-an-email')
    fireEvent.submit(container.querySelector('form')!)

    expect(await screen.findByTestId('account-error')).toHaveTextContent('Please enter a valid Email address.')
  })

  test('rejects an invalid phone number on submit', async () => {
    render(<EditAccountPage />)
    await screen.findByTestId('account-company_name')

    await userEvent.clear(screen.getByTestId('account-phone'))
    await userEvent.type(screen.getByTestId('account-phone'), 'abc')
    await userEvent.click(screen.getByTestId('account-submit'))

    expect(await screen.findByTestId('account-error')).toHaveTextContent('Please enter a valid Phone number.')
  })

  test('submits the update payload without an account_name field (unlike create)', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/leads/7') && options?.method === 'PUT') {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return undefined
    })
    render(<EditAccountPage />)
    await screen.findByTestId('account-company_name')

    await userEvent.click(screen.getByTestId('account-submit'))

    await waitFor(() => expect(push).toHaveBeenCalledWith('/accounts'))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.endsWith('/api/leads/7') && o?.method === 'PUT')
    const body = JSON.parse(call[1].body)
    expect(body).not.toHaveProperty('account_name')
    expect(body.company_name).toBe('Acme')
    expect(body.associate_ids).toEqual([5])
  })

  test('shows the server error message when saving fails', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/leads/7') && options?.method === 'PUT') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Account is locked.' }) })
      }
      return undefined
    })
    render(<EditAccountPage />)
    await screen.findByTestId('account-company_name')

    await userEvent.click(screen.getByTestId('account-submit'))

    expect(await screen.findByTestId('account-error')).toHaveTextContent('Account is locked.')
  })

  test('shows a fetch error with Retry when the account fails to load', async () => {
    mockFetchDefault((url) => {
      if (url.endsWith('/api/leads/7')) return Promise.resolve({ ok: false, json: async () => ({ message: 'Account not found.' }) })
      return undefined
    })
    render(<EditAccountPage />)

    expect(await screen.findByTestId('account-fetch-error')).toHaveTextContent('Account not found.')
  })

  test('cancel navigates back to the accounts list', async () => {
    render(<EditAccountPage />)
    await screen.findByTestId('account-company_name')
    await userEvent.click(screen.getByTestId('account-cancel'))
    expect(push).toHaveBeenCalledWith('/accounts')
  })
})
