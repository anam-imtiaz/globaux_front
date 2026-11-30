import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CompaniesPage from '../page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

function mockAuthValue(permissions: string[] = ['companies.create', 'companies.edit', 'companies.delete']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
  })
}

const COMPANY_A = { id: 1, title: 'Acme Corporation', status: true, created_at: '2026-01-01' }
const COMPANY_B = { id: 2, title: 'Globex Inc', status: false, created_at: '2026-02-01' }

const LIST_PAGE_1 = { data: [COMPANY_A, COMPANY_B], total: 2, last_page: 1, total_active: 1, total_inactive: 1 }

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/companies/export')) {
      return Promise.resolve({ ok: true, text: async () => '"https://cdn.example.com/exports/companies.csv"' })
    }
    if (url.includes('/api/companies')) {
      return Promise.resolve({ ok: true, json: async () => LIST_PAGE_1 })
    }
    if (url.includes('cdn.example.com')) {
      return Promise.resolve({ ok: true, blob: async () => new Blob(['csv']) })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function openRowMenu(companyId: number) {
  await userEvent.click(screen.getByTestId(`companies-row-${companyId}-menu`))
}

describe('CompaniesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    mockAuthValue()
    mockFetchDefault()
  })

  test('loads and renders the company list with an auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<CompaniesPage />)

    expect(await screen.findByTestId('companies-row-1')).toBeInTheDocument()
    expect(screen.getByTestId('companies-row-2')).toBeInTheDocument()
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/companies?')
    expect(url).toContain('page=1')
    expect(url).toContain('per_page=10')
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('renders total/active/inactive stats from the response', async () => {
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')

    expect(screen.getByText('Total').closest('div')).toHaveTextContent('2')
    expect(screen.getByText('Active', { selector: 'p' }).closest('div')).toHaveTextContent('1')
    expect(screen.getByText('Inactive', { selector: 'p' }).closest('div')).toHaveTextContent('1')
  })

  test('handles a bare-array list response defensively', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/companies') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => [COMPANY_A] })
      }
      return undefined
    })
    render(<CompaniesPage />)
    expect(await screen.findByTestId('companies-row-1')).toBeInTheDocument()
  })

  test('shows a fetch error banner with a working Retry button', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/companies') && !url.includes('export')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load companies.' }) })
      }
      return undefined
    })
    render(<CompaniesPage />)

    expect(await screen.findByTestId('companies-fetch-error')).toHaveTextContent('Failed to load companies.')

    mockFetchDefault()
    await userEvent.click(screen.getByTestId('companies-fetch-retry'))

    await waitFor(() => expect(screen.queryByTestId('companies-fetch-error')).not.toBeInTheDocument())
    expect(await screen.findByTestId('companies-row-1')).toBeInTheDocument()
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/companies') && !url.includes('export')) {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<CompaniesPage />)
    expect(await screen.findByTestId('companies-fetch-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('debounces the search input and resets to page 1', async () => {
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.type(screen.getByTestId('companies-search'), 'acme')

    await waitFor(() => expect(global.fetch).toHaveBeenCalled(), { timeout: 2000 })
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('search=acme')
    expect(url).toContain('page=1')
  })

  test('filtering by status sends the status param and resets to page 1', async () => {
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('companies-filter-active'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('status=1')
    expect(url).toContain('page=1')
  })

  test('filtering by inactive sends status=0', async () => {
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('companies-filter-inactive'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('status=0')
  })

  test('sorting by a column toggles asc/desc and sends sort params', async () => {
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    // Default sort is title/asc, so the first click on the already-active column flips to desc.
    await userEvent.click(screen.getByTestId('companies-sort-title'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    let [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_by=title')
    expect(url).toContain('sort_dir=desc')

    ;(global.fetch as jest.Mock).mockClear()
    await userEvent.click(screen.getByTestId('companies-sort-title'))
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    ;[url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_dir=asc')

    ;(global.fetch as jest.Mock).mockClear()
    await userEvent.click(screen.getByTestId('companies-sort-id'))
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    ;[url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_by=id')
    expect(url).toContain('sort_dir=asc')
  })

  test('paginating to another page requests that page', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/companies') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => ({ ...LIST_PAGE_1, total: 15, last_page: 2 }) })
      }
      return undefined
    })
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('companies-page-2'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('page=2')
  })

  test('hides Add/Edit/Remove actions when the user lacks the corresponding permission', async () => {
    mockAuthValue([])
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')

    expect(screen.queryByTestId('companies-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('companies-row-1-menu')).not.toBeInTheDocument()
  })

  test('shows Add/Edit/Remove actions when the user has the corresponding permissions', async () => {
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')

    expect(screen.getByTestId('companies-add')).toBeInTheDocument()
    await openRowMenu(1)
    expect(screen.getByTestId('companies-row-1-edit')).toBeInTheDocument()
    expect(screen.getByTestId('companies-row-1-delete')).toBeInTheDocument()
  })

  test('clicking Add Company navigates to /companies/add', async () => {
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    await userEvent.click(screen.getByTestId('companies-add'))
    expect(push).toHaveBeenCalledWith('/companies/add')
  })

  test('clicking Edit details navigates to /companies/:id/edit', async () => {
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('companies-row-1-edit'))
    expect(push).toHaveBeenCalledWith('/companies/edit?id=1')
  })

  test('shows a delete confirmation dialog naming the target company', async () => {
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('companies-row-1-delete'))

    expect(screen.getByText('Remove Company')).toBeInTheDocument()
    expect(screen.getByText((_, node) => node?.textContent === 'Are you sure you want to remove Acme Corporation? This action cannot be undone.')).toBeInTheDocument()
  })

  test('cancelling the delete dialog does not call the API', async () => {
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('companies-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('companies-delete-cancel'))

    expect(screen.queryByText('Remove Company')).not.toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('confirming delete calls DELETE with the auth token and refetches the list', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('companies-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('companies-delete-confirm'))

    await waitFor(() => expect(screen.queryByText('Remove Company')).not.toBeInTheDocument())
    const deleteCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/companies/1'))
    expect(deleteCall[1].method).toBe('DELETE')
    expect(deleteCall[1].headers.Authorization).toBe('Bearer tok-abc')
  })

  test('shows a delete error and keeps the dialog open on failure', async () => {
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Company is in use.' }) })
      }
      return undefined
    })
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('companies-row-1-delete'))
    await userEvent.click(screen.getByTestId('companies-delete-confirm'))

    expect(await screen.findByTestId('companies-delete-error')).toHaveTextContent('Company is in use.')
    expect(screen.getByText('Remove Company')).toBeInTheDocument()
  })

  test('goes back a page when deleting the last item on a non-first page', async () => {
    let call = 0
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') return Promise.resolve({ ok: true, json: async () => ({}) })
      if (url.includes('/api/companies') && !url.includes('export')) {
        call += 1
        if (call === 1) return Promise.resolve({ ok: true, json: async () => ({ ...LIST_PAGE_1, total: 11, last_page: 2 }) })
        if (url.includes('page=2')) return Promise.resolve({ ok: true, json: async () => ({ data: [COMPANY_B], total: 11, last_page: 2, total_active: 1, total_inactive: 1 }) })
        return Promise.resolve({ ok: true, json: async () => ({ ...LIST_PAGE_1, total: 10, last_page: 1 }) })
      }
      return undefined
    })
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    await userEvent.click(screen.getByTestId('companies-page-2'))
    expect(await screen.findByTestId('companies-row-2')).toBeInTheDocument()

    await openRowMenu(2)
    await userEvent.click(screen.getByTestId('companies-row-2-delete'))
    await userEvent.click(screen.getByTestId('companies-delete-confirm'))

    await waitFor(() => {
      const lastCall = (global.fetch as jest.Mock).mock.calls.filter(([u]) => u.includes('/api/companies') && !u.includes('export')).at(-1)!
      expect(lastCall[0]).toContain('page=1')
    })
  })

  test('exports the current search results as a CSV download', async () => {
    render(<CompaniesPage />)
    await screen.findByTestId('companies-row-1')
    await userEvent.type(screen.getByTestId('companies-search'), 'acme')
    await waitFor(() => expect(screen.getByTestId('companies-search')).toHaveValue('acme'))

    await userEvent.click(screen.getByTestId('companies-export'))

    await waitFor(() => {
      const exportCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/companies/export'))
      expect(exportCall).toBeDefined()
    })
  })
})
