import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import UsersPage from '../page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

function mockAuthValue(permissions: string[] = ['users.create', 'users.edit', 'users.delete']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
  })
}

const USER_A = { id: 1, first_name: 'Ada', last_name: 'Lovelace', username: 'ada', email: 'ada@example.com', status: 'active', created_at: '2026-01-01' }
const USER_B = { id: 2, first_name: 'Grace', last_name: 'Hopper', username: 'grace', email: 'grace@example.com', status: 'inactive', created_at: '2026-02-01' }

const LIST_PAGE_1 = { data: [USER_A, USER_B], total: 2, last_page: 1, total_active: 1, total_inactive: 1 }

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/users/export')) {
      return Promise.resolve({ ok: true, text: async () => '"https://cdn.example.com/exports/users.csv"' })
    }
    if (url.includes('/api/users')) {
      return Promise.resolve({ ok: true, json: async () => LIST_PAGE_1 })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function openRowMenu(userId: number) {
  await userEvent.click(screen.getByTestId(`users-row-${userId}-menu`))
}

describe('UsersPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    mockAuthValue()
    mockFetchDefault()
  })

  test('loads and renders the user list with an auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<UsersPage />)

    expect(await screen.findByTestId('users-row-1')).toBeInTheDocument()
    expect(screen.getByTestId('users-row-2')).toBeInTheDocument()
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/users?')
    expect(url).toContain('page=1')
    expect(url).toContain('per_page=10')
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('reads total and last_page from a Laravel-style nested meta response', async () => {
    // The real API wraps pagination info under `meta` (Laravel's default paginated
    // resource shape) rather than at the top level — this guards against reading
    // from the wrong path and silently losing pagination controls.
    mockFetchDefault((url) => {
      if (url.includes('/api/users') && !url.includes('export')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            data: [USER_A, USER_B],
            links: { first: null, last: null, prev: null, next: null },
            meta: { current_page: 1, from: 1, last_page: 2, per_page: 2, to: 2, total: 21 },
            total_active: 20,
            total_inactive: 1,
          }),
        })
      }
      return undefined
    })
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')

    expect(screen.getByText('Showing 1–10 of 21 users')).toBeInTheDocument()
    expect(screen.getByText('Total').closest('div')).toHaveTextContent('21')
    expect(screen.getByTestId('users-page-2')).toBeInTheDocument()
  })

  test('renders total/active/inactive stats from the response', async () => {
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')

    expect(screen.getByText('Total').closest('div')).toHaveTextContent('2')
    expect(screen.getByText('Active').closest('div')).toHaveTextContent('1')
    expect(screen.getByText('Inactive').closest('div')).toHaveTextContent('1')
  })

  test('handles a bare-array list response defensively', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/users') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => [USER_A] })
      }
      return undefined
    })
    render(<UsersPage />)
    expect(await screen.findByTestId('users-row-1')).toBeInTheDocument()
  })

  test('shows a fetch error banner with a working Retry button', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/users') && !url.includes('export')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load users.' }) })
      }
      return undefined
    })
    render(<UsersPage />)

    expect(await screen.findByTestId('users-fetch-error')).toHaveTextContent('Failed to load users.')

    mockFetchDefault()
    await userEvent.click(screen.getByTestId('users-fetch-retry'))

    await waitFor(() => expect(screen.queryByTestId('users-fetch-error')).not.toBeInTheDocument())
    expect(await screen.findByTestId('users-row-1')).toBeInTheDocument()
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/users') && !url.includes('export')) {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<UsersPage />)
    expect(await screen.findByTestId('users-fetch-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('debounces the search input and resets to page 1', async () => {
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.type(screen.getByTestId('users-search'), 'ada')

    await waitFor(() => expect(global.fetch).toHaveBeenCalled(), { timeout: 2000 })
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('search=ada')
    expect(url).toContain('page=1')
  })

  test('filtering by status sends the status param and resets to page 1', async () => {
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('users-filter-active'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('status=active')
    expect(url).toContain('page=1')
  })

  test('filtering by inactive status sends status=inactive', async () => {
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('users-filter-inactive'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('status=inactive')
    expect(url).toContain('page=1')
  })

  test('sorting by a column maps the UI key to the API sort field', async () => {
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    // Default sort is name/asc, so the first click on the already-active column flips to desc.
    await userEvent.click(screen.getByTestId('users-sort-name'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    let [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_by=first_name')
    expect(url).toContain('sort_dir=desc')

    ;(global.fetch as jest.Mock).mockClear()
    await userEvent.click(screen.getByTestId('users-sort-name'))
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    ;[url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_dir=asc')
  })

  test('paginating to another page requests that page', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/users') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => ({ ...LIST_PAGE_1, total: 15, last_page: 2 }) })
      }
      return undefined
    })
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('users-page-2'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('page=2')
  })

  test('hides Add/Edit/Remove actions when the user lacks the corresponding permission', async () => {
    mockAuthValue([])
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')

    expect(screen.queryByTestId('users-add')).not.toBeInTheDocument()
    // With neither users.edit nor users.delete, the row action menu itself isn't rendered.
    expect(screen.queryByTestId('users-row-1-menu')).not.toBeInTheDocument()
  })

  test('shows Add/Edit/Remove actions when the user has the corresponding permissions', async () => {
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')

    expect(screen.getByTestId('users-add')).toBeInTheDocument()
    await openRowMenu(1)
    expect(screen.getByTestId('users-row-1-edit')).toBeInTheDocument()
    expect(screen.getByTestId('users-row-1-delete')).toBeInTheDocument()
  })

  test('clicking Add User navigates to /users/add', async () => {
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    await userEvent.click(screen.getByTestId('users-add'))
    expect(push).toHaveBeenCalledWith('/users/add')
  })

  test('clicking Edit details navigates to /users/edit?id=:id', async () => {
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('users-row-1-edit'))
    expect(push).toHaveBeenCalledWith('/users/edit?id=1')
  })

  test('shows a delete confirmation dialog naming the target user', async () => {
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('users-row-1-delete'))

    expect(screen.getByText('Remove User')).toBeInTheDocument()
    expect(screen.getByText((_, node) => node?.textContent === 'Are you sure you want to remove Ada Lovelace? This action cannot be undone.')).toBeInTheDocument()
  })

  test('cancelling the delete dialog does not call the API', async () => {
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('users-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('users-delete-cancel'))

    expect(screen.queryByText('Remove User')).not.toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('confirming delete calls DELETE with the auth token and refetches the list', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('users-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('users-delete-confirm'))

    await waitFor(() => expect(screen.queryByText('Remove User')).not.toBeInTheDocument())
    const deleteCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/users/1'))
    expect(deleteCall[1].method).toBe('DELETE')
    expect(deleteCall[1].headers.Authorization).toBe('Bearer tok-abc')
  })

  test('shows a delete error and keeps the dialog open on failure', async () => {
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Cannot remove the last admin.' }) })
      }
      return undefined
    })
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('users-row-1-delete'))
    await userEvent.click(screen.getByTestId('users-delete-confirm'))

    expect(await screen.findByTestId('users-delete-error')).toHaveTextContent('Cannot remove the last admin.')
    expect(screen.getByText('Remove User')).toBeInTheDocument()
  })

  test('goes back a page when deleting the last item on a non-first page', async () => {
    let call = 0
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') return Promise.resolve({ ok: true, json: async () => ({}) })
      if (url.includes('/api/users') && !url.includes('export')) {
        call += 1
        if (call === 1) return Promise.resolve({ ok: true, json: async () => ({ ...LIST_PAGE_1, total: 11, last_page: 2 }) })
        if (url.includes('page=2')) return Promise.resolve({ ok: true, json: async () => ({ data: [USER_B], total: 11, last_page: 2, total_active: 1, total_inactive: 1 }) })
        return Promise.resolve({ ok: true, json: async () => ({ ...LIST_PAGE_1, total: 10, last_page: 1 }) })
      }
      return undefined
    })
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    await userEvent.click(screen.getByTestId('users-page-2'))
    expect(await screen.findByTestId('users-row-2')).toBeInTheDocument()

    await openRowMenu(2)
    await userEvent.click(screen.getByTestId('users-row-2-delete'))
    await userEvent.click(screen.getByTestId('users-delete-confirm'))

    await waitFor(() => {
      const lastCall = (global.fetch as jest.Mock).mock.calls.filter(([u]) => u.includes('/api/users') && !u.includes('export')).at(-1)!
      expect(lastCall[0]).toContain('page=1')
    })
  })

  test('exports the current search results as a CSV download', async () => {
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    await userEvent.type(screen.getByTestId('users-search'), 'ada')
    await waitFor(() => expect(screen.getByTestId('users-search')).toHaveValue('ada'))

    await userEvent.click(screen.getByTestId('users-export'))

    await waitFor(() => {
      const exportCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/users/export'))
      expect(exportCall).toBeDefined()
    })
  })

  test('shows an export error when the export endpoint fails', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/users/export')) {
        return Promise.resolve({ ok: false, text: async () => '' })
      }
      return undefined
    })
    render(<UsersPage />)
    await screen.findByTestId('users-row-1')
    await userEvent.click(screen.getByTestId('users-export'))

    expect(await screen.findByTestId('users-export-error')).toHaveTextContent('Export failed. Please try again.')
  })
})
