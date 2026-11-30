import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AddAccountPage from '../page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

const ASSOCIATES = [{ id: 5, first_name: 'Assoc', last_name: 'A' }]
const COUNTRIES = [{ id: 1, country_name: 'USA' }]
const ORG_TYPES = ['Corporation']
const LEAD_STATUSES = ['active', 'prospect']

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/users')) return Promise.resolve({ ok: true, json: async () => ({ users: ASSOCIATES }) })
    if (url.includes('/api/countries')) return Promise.resolve({ ok: true, json: async () => ({ countries: COUNTRIES }) })
    if (url.includes('/api/leads/organization-type-list')) return Promise.resolve({ ok: true, json: async () => ({ data: ORG_TYPES }) })
    if (url.includes('/api/lead-statuses')) return Promise.resolve({ ok: true, json: async () => ({ data: LEAD_STATUSES }) })
    if (url.includes('/api/leads/verify-company-name/')) return Promise.resolve({ ok: true, json: async () => ({ data: [] }) })
    if (url.endsWith('/api/leads') && (!options || !options.method)) return Promise.resolve({ ok: true, json: async () => ([]) })
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

function mockAuthValue(permissions: string[] = ['view-account.view', 'view-account.create']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
  })
}

async function waitForRefDataLoaded() {
  await waitFor(() => expect(screen.getByTestId('account-org_type')).not.toBeDisabled())
}

describe('AddAccountPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAuthValue()
    mockFetchDefault()
  })

  test('renders the required Company Name field, locked until set via the search flow', async () => {
    render(<AddAccountPage />)
    await waitForRefDataLoaded()

    expect(screen.getByTestId('account-company_name')).toHaveAttribute('readonly')
    expect(screen.getByTestId('account-company_name')).toHaveValue('')
  })

  test('rejects an invalid email on submit', async () => {
    const { container } = render(<AddAccountPage />)
    await waitForRefDataLoaded()

    await userEvent.type(screen.getByTestId('account-email'), 'not-an-email')
    // type="email" makes this HTML-invalid — bypass native constraint validation the same
    // way as other forms in this repo, to reach the component's own submit-time check.
    fireEvent.submit(container.querySelector('form')!)

    expect(await screen.findByTestId('account-error')).toHaveTextContent('Please enter a valid Email address.')
  })

  test('rejects an invalid phone number on submit', async () => {
    render(<AddAccountPage />)
    await waitForRefDataLoaded()

    await userEvent.type(screen.getByTestId('account-phone'), 'abc')
    await userEvent.click(screen.getByTestId('account-submit'))

    expect(await screen.findByTestId('account-error')).toHaveTextContent('Please enter a valid Phone number.')
  })

  test('rejects an invalid mobile number on submit', async () => {
    render(<AddAccountPage />)
    await waitForRefDataLoaded()

    await userEvent.type(screen.getByTestId('account-mobile'), 'abc')
    await userEvent.click(screen.getByTestId('account-submit'))

    expect(await screen.findByTestId('account-error')).toHaveTextContent('Please enter a valid Mobile number.')
  })

  test('shows an inline phone error after blur', async () => {
    render(<AddAccountPage />)
    await waitForRefDataLoaded()

    await userEvent.type(screen.getByTestId('account-phone'), 'abc')
    await userEvent.tab()

    expect(await screen.findByText('Enter a valid phone number')).toBeInTheDocument()
  })

  test('adding a contact caps at 5 rows', async () => {
    render(<AddAccountPage />)
    await waitForRefDataLoaded()

    for (let i = 0; i < 6; i++) {
      await userEvent.click(screen.getByTestId('account-add-contact'))
    }
    expect(screen.getByTestId('account-add-contact')).toBeDisabled()
  })

  test('submits the create payload with contacts and selected associates', async () => {
    const created = { id: 42 }
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/leads') && options?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => created })
      }
      return undefined
    })
    render(<AddAccountPage />)
    await waitForRefDataLoaded()

    await userEvent.type(screen.getByTestId(/^account-contact-.*-first_name$/), 'Jane')
    await userEvent.type(screen.getByTestId(/^account-contact-.*-last_name$/), 'Doe')
    await userEvent.selectOptions(screen.getByTestId('account-lead_status'), 'active')
    await userEvent.click(screen.getByTestId('account-associate-5'))
    await userEvent.click(screen.getByTestId('account-submit'))

    await waitFor(() => expect(push).toHaveBeenCalledWith('/accounts/'))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.endsWith('/api/leads') && o?.method === 'POST')
    const body = JSON.parse(call[1].body)
    expect(body.contacts).toEqual([{ first_name: 'Jane', last_name: 'Doe' }])
    expect(body.associate_ids).toEqual([5])
    expect(body.status).toBe('active')
  })

  test('shows the server error message when creation fails', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/leads') && options?.method === 'POST') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Company name already exists.' }) })
      }
      return undefined
    })
    render(<AddAccountPage />)
    await waitForRefDataLoaded()

    await userEvent.click(screen.getByTestId('account-submit'))

    expect(await screen.findByTestId('account-error')).toHaveTextContent('Company name already exists.')
  })

  test('shows a network error message when the request throws', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/leads') && options?.method === 'POST') {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<AddAccountPage />)
    await waitForRefDataLoaded()

    await userEvent.click(screen.getByTestId('account-submit'))

    expect(await screen.findByTestId('account-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('Check All / Uncheck All toggle every associate checkbox', async () => {
    render(<AddAccountPage />)
    await waitForRefDataLoaded()

    await userEvent.click(screen.getByTestId('account-check-all-associates'))
    expect(screen.getByTestId('account-associate-5')).toBeChecked()

    await userEvent.click(screen.getByTestId('account-uncheck-all-associates'))
    expect(screen.getByTestId('account-associate-5')).not.toBeChecked()
  })

  test('shows a reference-data error banner with Retry when a lookup call fails', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/countries')) return Promise.reject(new Error('down'))
      return undefined
    })
    render(<AddAccountPage />)

    expect(await screen.findByTestId('account-ref-data-error')).toHaveTextContent('Some form data failed to load. Fields relying on it may be incomplete.')
  })

  test('cancel navigates back to the accounts list', async () => {
    render(<AddAccountPage />)
    await waitForRefDataLoaded()
    await userEvent.click(screen.getByTestId('account-cancel'))
    expect(push).toHaveBeenCalledWith('/accounts')
  })
})
