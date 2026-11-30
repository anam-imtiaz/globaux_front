import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AccountsPage from '../page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

function mockAuthValue(permissions: string[] = ['view-account.view', 'view-account.create', 'view-account.edit', 'view-account.delete', 'view-meeting.view', 'view-meeting.create']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
  })
}

const GROUPED_RESPONSE = {
  'Ada Lovelace': {
    accounts: [
      { lead_id: 1, user_id: 5, company_title: 'Acme', do_not_call: false, last_updated: '2026-01-01', status_title: 'Active', status_color_code: '#0f0', archive: false },
      { lead_id: 2, user_id: 5, company_title: 'Beta Co', do_not_call: false, last_updated: '2026-01-02', status_title: 'Prospect', status_color_code: '#f0f', archive: false },
    ],
  },
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/leads/accounts-with-associates')) {
      return Promise.resolve({ ok: true, json: async () => ({ data: GROUPED_RESPONSE }) })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

describe('AccountsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAuthValue()
    mockFetchDefault()
  })

  test('loads and renders accounts grouped by associate', async () => {
    render(<AccountsPage />)

    expect(await screen.findByTestId('accounts-row-1')).toBeInTheDocument()
    expect(screen.getByTestId('accounts-row-2')).toBeInTheDocument()
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument()
  })

  test('renders total/associates/active/prospect stats', async () => {
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    expect(screen.getByTestId('accounts-stat-total')).toHaveTextContent('2')
    expect(screen.getByTestId('accounts-stat-associates')).toHaveTextContent('1')
    expect(screen.getByTestId('accounts-stat-active')).toHaveTextContent('1')
    expect(screen.getByTestId('accounts-stat-prospect')).toHaveTextContent('1')
  })

  test('counts an account shared by several associates only once in the stats', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/leads/accounts-with-associates')) {
        return Promise.resolve({ ok: true, json: async () => ({ data: {
          ...GROUPED_RESPONSE,
          'Grace Hopper': {
            accounts: [
              { lead_id: 1, user_id: 6, company_title: 'Acme', do_not_call: false, last_updated: '2026-01-01', status_title: 'Active', status_color_code: '#0f0', archive: false },
            ],
          },
        } }) })
      }
      return undefined
    })
    render(<AccountsPage />)
    await screen.findByText('Grace Hopper')

    expect(screen.getByTestId('accounts-stat-total')).toHaveTextContent('2')
    expect(screen.getByTestId('accounts-stat-associates')).toHaveTextContent('2')
    expect(screen.getByTestId('accounts-stat-active')).toHaveTextContent('1')
  })

  test('shows a fetch error banner with a working Retry button', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/leads/accounts-with-associates')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load accounts.' }) })
      }
      return undefined
    })
    render(<AccountsPage />)

    expect(await screen.findByTestId('accounts-fetch-error')).toHaveTextContent('Failed to load accounts.')

    mockFetchDefault()
    await userEvent.click(screen.getByTestId('accounts-fetch-retry'))

    expect(await screen.findByTestId('accounts-row-1')).toBeInTheDocument()
  })

  test('filters client-side by search text', async () => {
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    await userEvent.type(screen.getByTestId('accounts-search'), 'Beta')

    expect(screen.queryByTestId('accounts-row-1')).not.toBeInTheDocument()
    expect(screen.getByTestId('accounts-row-2')).toBeInTheDocument()
  })

  test('clicking the Active stat card filters the list by status', async () => {
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    await userEvent.click(screen.getByTestId('accounts-stat-active'))

    expect(screen.getByTestId('accounts-row-1')).toBeInTheDocument()
    expect(screen.queryByTestId('accounts-row-2')).not.toBeInTheDocument()
  })

  test('hides New Account button and row actions without the corresponding permissions', async () => {
    mockAuthValue([])
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    expect(screen.queryByTestId('accounts-new-account')).not.toBeInTheDocument()
    expect(screen.queryByTestId('accounts-row-1-view')).not.toBeInTheDocument()
    expect(screen.queryByTestId('accounts-row-1-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('accounts-row-1-add-meeting')).not.toBeInTheDocument()
    expect(screen.queryByTestId('accounts-row-1-view-meetings')).not.toBeInTheDocument()
    expect(screen.queryByTestId('accounts-row-1-delete')).not.toBeInTheDocument()
  })

  test('shows only the View row action when the user has view-account.view but no other permission', async () => {
    mockAuthValue(['view-account.view'])
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    expect(screen.getByTestId('accounts-row-1-view')).toBeInTheDocument()
    expect(screen.queryByTestId('accounts-row-1-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('accounts-row-1-add-meeting')).not.toBeInTheDocument()
    expect(screen.queryByTestId('accounts-row-1-view-meetings')).not.toBeInTheDocument()
    expect(screen.queryByTestId('accounts-row-1-delete')).not.toBeInTheDocument()
  })

  test('navigates on View / Edit / Add Meeting / View Meetings row actions', async () => {
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    await userEvent.click(screen.getByTestId('accounts-row-1-view'))
    expect(push).toHaveBeenCalledWith('/accounts/view?id=1')

    await userEvent.click(screen.getByTestId('accounts-row-1-edit'))
    expect(push).toHaveBeenCalledWith('/accounts/edit?id=1')

    await userEvent.click(screen.getByTestId('accounts-row-1-add-meeting'))
    expect(push).toHaveBeenCalledWith('/accounts/meetings/add?id=1')

    await userEvent.click(screen.getByTestId('accounts-row-1-view-meetings'))
    expect(push).toHaveBeenCalledWith('/accounts/meetings?id=1')
  })

  test('shows a delete confirmation dialog and removes the account on confirm', async () => {
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    await userEvent.click(screen.getByTestId('accounts-row-1-delete'))
    expect(screen.getByText('Delete Account')).toBeInTheDocument()
    expect(screen.getByText('Acme', { selector: 'span.font-semibold' })).toBeInTheDocument()

    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/leads/1') && options?.method === 'DELETE') {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return undefined
    })
    await userEvent.click(screen.getByTestId('accounts-delete-confirm'))

    await waitFor(() => expect(screen.queryByText('Delete Account')).not.toBeInTheDocument())
    expect(screen.queryByTestId('accounts-row-1')).not.toBeInTheDocument()
  })

  test('cancelling the delete dialog leaves the account in place', async () => {
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    await userEvent.click(screen.getByTestId('accounts-row-1-delete'))
    await userEvent.click(screen.getByTestId('accounts-delete-cancel'))

    expect(screen.queryByText('Delete Account')).not.toBeInTheDocument()
    expect(screen.getByTestId('accounts-row-1')).toBeInTheDocument()
  })

  test('shows a delete error and keeps the dialog open on failure', async () => {
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')
    await userEvent.click(screen.getByTestId('accounts-row-1-delete'))

    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/leads/1') && options?.method === 'DELETE') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Account has active meetings.' }) })
      }
      return undefined
    })
    await userEvent.click(screen.getByTestId('accounts-delete-confirm'))

    expect(await screen.findByTestId('accounts-delete-error')).toHaveTextContent('Account has active meetings.')
    expect(screen.getByText('Delete Account')).toBeInTheDocument()
  })

  test('opens the New Account search modal', async () => {
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    await userEvent.click(screen.getByTestId('accounts-new-account'))

    expect(screen.getByRole('heading', { name: 'New Account' })).toBeInTheDocument()
    expect(screen.getByTestId('account-search-modal-input')).toBeInTheDocument()
  })

  test('exports with the current search term', async () => {
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')
    await userEvent.type(screen.getByTestId('accounts-search'), 'Acme')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('accounts-export'))

    await waitFor(() => {
      const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/leads/export-accounts-with-associates'))
      expect(call).toBeDefined()
      expect(call[0]).toContain('search=Acme')
    })
  })

  test('downloads the file when the export responds with a url', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/leads/export-accounts-with-associates')) {
        return Promise.resolve({ ok: true, json: async () => ({ url: 'https://api.example.com/exports/accounts.xlsx' }) })
      }
      return undefined
    })
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await userEvent.click(screen.getByTestId('accounts-export'))

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1))
    const anchor = clickSpy.mock.instances[0] as HTMLAnchorElement
    expect(anchor.href).toBe('https://api.example.com/exports/accounts.xlsx')
    expect(anchor.download).toBe('accounts.xlsx')
    clickSpy.mockRestore()
  })

  test('shows an error instead of failing silently when the export response has no usable file url', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/leads/export-accounts-with-associates')) {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return undefined
    })
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    await userEvent.click(screen.getByTestId('accounts-export'))

    expect(await screen.findByTestId('accounts-export-error')).toHaveTextContent('Export failed: no file URL returned.')
  })

  test('shows the server error message when the export request fails', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/leads/export-accounts-with-associates')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Export failed.' }) })
      }
      return undefined
    })
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    await userEvent.click(screen.getByTestId('accounts-export'))

    expect(await screen.findByTestId('accounts-export-error')).toHaveTextContent('Export failed.')
  })

  test('shows a generic error instead of throwing when the export response body is not valid JSON', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/leads/export-accounts-with-associates')) {
        return Promise.resolve({ ok: true, json: () => Promise.reject(new Error('bad json')) })
      }
      return undefined
    })
    render(<AccountsPage />)
    await screen.findByTestId('accounts-row-1')

    await userEvent.click(screen.getByTestId('accounts-export'))

    expect(await screen.findByTestId('accounts-export-error')).toHaveTextContent('Export failed: no file URL returned.')
  })
})
