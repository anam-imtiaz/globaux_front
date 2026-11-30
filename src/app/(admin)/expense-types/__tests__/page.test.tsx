import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ExpenseTypesPage from '../page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

function mockAuthValue(permissions: string[] = ['expense-types.create', 'expense-types.edit', 'expense-types.delete']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
  })
}

const EXPENSE_TYPE_A = { id: 1, title: 'Service Expense', status: true, is_night: true, is_meeting: false, created_at: '2026-01-01' }
const EXPENSE_TYPE_B = { id: 2, title: 'Meeting Expense', status: true, is_night: false, is_meeting: true, created_at: '2026-02-01' }

const LIST_PAGE_1 = { data: [EXPENSE_TYPE_A, EXPENSE_TYPE_B], meta: { total: 2, last_page: 1 }, total_is_night: 1, total_is_meeting: 1 }

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/revenue-types/export')) {
      return Promise.resolve({ ok: true, text: async () => '"https://cdn.example.com/exports/expense-types.csv"' })
    }
    if (url.includes('cdn.example.com')) {
      return Promise.resolve({ ok: true, blob: async () => new Blob(['csv']) })
    }
    if (url.includes('/api/revenue-types')) {
      return Promise.resolve({ ok: true, json: async () => LIST_PAGE_1 })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function openRowMenu(id: number) {
  await userEvent.click(screen.getByTestId(`expense-types-row-${id}-menu`))
}

describe('ExpenseTypesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    mockAuthValue()
    mockFetchDefault()
  })

  test('loads and renders the expense type list with an auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<ExpenseTypesPage />)

    expect(await screen.findByTestId('expense-types-row-1')).toBeInTheDocument()
    expect(screen.getByTestId('expense-types-row-2')).toBeInTheDocument()
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/revenue-types?')
    expect(url).toContain('page=1')
    expect(url).toContain('per_page=10')
    expect(url).toContain('sort_by=id')
    expect(url).toContain('sort_dir=desc')
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('renders Total/Night/Meeting stats from the response', async () => {
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')

    expect(screen.getByText('Total').closest('div')).toHaveTextContent('2')
    expect(screen.getByText('Night').closest('div')).toHaveTextContent('1')
    expect(screen.getByText('Meeting').closest('div')).toHaveTextContent('1')
  })

  test('handles a bare-array list response defensively', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => [EXPENSE_TYPE_A] })
      }
      return undefined
    })
    render(<ExpenseTypesPage />)
    expect(await screen.findByTestId('expense-types-row-1')).toBeInTheDocument()
  })

  test('falls back to revenue_types/revenueTypes envelope keys and flat total/last_page', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => ({ revenue_types: [EXPENSE_TYPE_A], total: 1, last_page: 1 }) })
      }
      return undefined
    })
    render(<ExpenseTypesPage />)
    expect(await screen.findByTestId('expense-types-row-1')).toBeInTheDocument()
  })

  test('shows a fetch error banner with a working Retry button', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types') && !url.includes('export')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load expense types.' }) })
      }
      return undefined
    })
    render(<ExpenseTypesPage />)

    expect(await screen.findByTestId('expense-types-fetch-error')).toHaveTextContent('Failed to load expense types.')

    mockFetchDefault()
    await userEvent.click(screen.getByTestId('expense-types-fetch-retry'))

    await waitFor(() => expect(screen.queryByTestId('expense-types-fetch-error')).not.toBeInTheDocument())
    expect(await screen.findByTestId('expense-types-row-1')).toBeInTheDocument()
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types') && !url.includes('export')) {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<ExpenseTypesPage />)
    expect(await screen.findByTestId('expense-types-fetch-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('debounces the search input and resets to page 1', async () => {
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.type(screen.getByTestId('expense-types-search'), 'service')

    await waitFor(() => expect(global.fetch).toHaveBeenCalled(), { timeout: 2000 })
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('search=service')
    expect(url).toContain('page=1')
  })

  test('sorting by ID toggles asc/desc and sends sort_by/sort_dir params', async () => {
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    // Default sort is id/desc, so the first click on the already-active column flips to asc.
    await userEvent.click(screen.getByTestId('expense-types-sort-id'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    let [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_by=id')
    expect(url).toContain('sort_dir=asc')

    ;(global.fetch as jest.Mock).mockClear()
    await userEvent.click(screen.getByTestId('expense-types-sort-id'))
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    ;[url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_dir=desc')
  })

  test('sorting by a different column starts ascending and sends its sort_by key', async () => {
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('expense-types-sort-title'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_by=title')
    expect(url).toContain('sort_dir=asc')
  })

  test('paginating to another page requests that page', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => ({ data: LIST_PAGE_1.data, meta: { total: 15, last_page: 2 } }) })
      }
      return undefined
    })
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('expense-types-page-2'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('page=2')
  })

  test('hides Add/Edit/Remove actions when the user lacks the corresponding permission', async () => {
    mockAuthValue([])
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')

    expect(screen.queryByTestId('expense-types-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('expense-types-row-1-menu')).not.toBeInTheDocument()
  })

  test('shows Add/Edit/Remove actions when the user has the corresponding permissions', async () => {
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')

    expect(screen.getByTestId('expense-types-add')).toBeInTheDocument()
    await openRowMenu(1)
    expect(screen.getByTestId('expense-types-row-1-edit')).toBeInTheDocument()
    expect(screen.getByTestId('expense-types-row-1-delete')).toBeInTheDocument()
  })

  test('clicking Add Expense Type navigates to /expense-types/add', async () => {
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')
    await userEvent.click(screen.getByTestId('expense-types-add'))
    expect(push).toHaveBeenCalledWith('/expense-types/add')
  })

  test('clicking Edit details navigates to /expense-types/edit?id=:id', async () => {
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('expense-types-row-1-edit'))
    expect(push).toHaveBeenCalledWith('/expense-types/edit?id=1')
  })

  test('shows a delete confirmation dialog naming the target expense type', async () => {
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('expense-types-row-1-delete'))

    expect(screen.getByText('Remove Expense Type')).toBeInTheDocument()
    expect(screen.getByText((_, node) => node?.textContent === 'Are you sure you want to remove Service Expense? This action cannot be undone.')).toBeInTheDocument()
  })

  test('cancelling the delete dialog does not call the API', async () => {
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('expense-types-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('expense-types-delete-cancel'))

    expect(screen.queryByText('Remove Expense Type')).not.toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('confirming delete calls DELETE with the auth token and refetches the list', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('expense-types-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('expense-types-delete-confirm'))

    await waitFor(() => expect(screen.queryByText('Remove Expense Type')).not.toBeInTheDocument())
    const deleteCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/revenue-types/1'))
    expect(deleteCall[1].method).toBe('DELETE')
    expect(deleteCall[1].headers.Authorization).toBe('Bearer tok-abc')
  })

  test('shows a delete error and keeps the dialog open on failure', async () => {
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Expense type is in use.' }) })
      }
      return undefined
    })
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('expense-types-row-1-delete'))
    await userEvent.click(screen.getByTestId('expense-types-delete-confirm'))

    expect(await screen.findByTestId('expense-types-delete-error')).toHaveTextContent('Expense type is in use.')
    expect(screen.getByText('Remove Expense Type')).toBeInTheDocument()
  })

  test('goes back a page when deleting the last item on a non-first page', async () => {
    let call = 0
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') return Promise.resolve({ ok: true, json: async () => ({}) })
      if (url.includes('/api/revenue-types') && !url.includes('export')) {
        call += 1
        if (call === 1) return Promise.resolve({ ok: true, json: async () => ({ data: LIST_PAGE_1.data, meta: { total: 11, last_page: 2 } }) })
        if (url.includes('page=2')) return Promise.resolve({ ok: true, json: async () => ({ data: [EXPENSE_TYPE_B], meta: { total: 11, last_page: 2 } }) })
        return Promise.resolve({ ok: true, json: async () => ({ data: LIST_PAGE_1.data, meta: { total: 10, last_page: 1 } }) })
      }
      return undefined
    })
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')
    await userEvent.click(screen.getByTestId('expense-types-page-2'))
    expect(await screen.findByTestId('expense-types-row-2')).toBeInTheDocument()

    await openRowMenu(2)
    await userEvent.click(screen.getByTestId('expense-types-row-2-delete'))
    await userEvent.click(screen.getByTestId('expense-types-delete-confirm'))

    await waitFor(() => {
      const lastCall = (global.fetch as jest.Mock).mock.calls.filter(([u]) => u.includes('/api/revenue-types') && !u.includes('export')).at(-1)!
      expect(lastCall[0]).toContain('page=1')
    })
  })

  test('exports the current search results as a CSV download', async () => {
    render(<ExpenseTypesPage />)
    await screen.findByTestId('expense-types-row-1')
    await userEvent.type(screen.getByTestId('expense-types-search'), 'service')
    await waitFor(() => expect(screen.getByTestId('expense-types-search')).toHaveValue('service'))

    await userEvent.click(screen.getByTestId('expense-types-export'))

    await waitFor(() => {
      const exportCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/revenue-types/export'))
      expect(exportCall).toBeDefined()
    })
  })
})
