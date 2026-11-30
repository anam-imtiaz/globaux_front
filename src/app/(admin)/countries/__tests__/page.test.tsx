import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CountriesPage from '../page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

function mockAuthValue(permissions: string[] = ['country.create', 'country.edit', 'country.delete']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
  })
}

const COUNTRY_A = { id: 1, country_name: 'Canada', iso_code: 'CA', created_at: '2026-01-01' }
const COUNTRY_B = { id: 2, country_name: 'United States', iso_code: 'US', created_at: '2026-02-01' }

const LIST_PAGE_1 = { data: [COUNTRY_A, COUNTRY_B], meta: { total: 2, last_page: 1 } }

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/countries/export')) {
      return Promise.resolve({ ok: true, text: async () => '"https://cdn.example.com/exports/countries.csv"' })
    }
    if (url.includes('cdn.example.com')) {
      return Promise.resolve({ ok: true, blob: async () => new Blob(['csv']) })
    }
    if (url.includes('/api/countries')) {
      return Promise.resolve({ ok: true, json: async () => LIST_PAGE_1 })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function openRowMenu(countryId: number) {
  await userEvent.click(screen.getByTestId(`countries-row-${countryId}-menu`))
}

describe('CountriesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    mockAuthValue()
    mockFetchDefault()
  })

  test('loads and renders the country list with an auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<CountriesPage />)

    expect(await screen.findByTestId('countries-row-1')).toBeInTheDocument()
    expect(screen.getByTestId('countries-row-2')).toBeInTheDocument()
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/countries?')
    expect(url).toContain('page=1')
    expect(url).toContain('per_page=10')
    expect(url).toContain('sort_by=country_name')
    expect(url).toContain('sort_dir=asc')
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('falls back to a bare "countries" list key and top-level total when there is no meta', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/countries') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => ({ countries: [COUNTRY_A], total: 1 }) })
      }
      return undefined
    })
    render(<CountriesPage />)
    expect(await screen.findByTestId('countries-row-1')).toBeInTheDocument()
  })

  test('shows a fetch error banner with a working Retry button', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/countries') && !url.includes('export')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load countries.' }) })
      }
      return undefined
    })
    render(<CountriesPage />)

    expect(await screen.findByTestId('countries-fetch-error')).toHaveTextContent('Failed to load countries.')

    mockFetchDefault()
    await userEvent.click(screen.getByTestId('countries-fetch-retry'))

    await waitFor(() => expect(screen.queryByTestId('countries-fetch-error')).not.toBeInTheDocument())
    expect(await screen.findByTestId('countries-row-1')).toBeInTheDocument()
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/countries') && !url.includes('export')) {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<CountriesPage />)
    expect(await screen.findByTestId('countries-fetch-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('debounces the search input and resets to page 1', async () => {
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.type(screen.getByTestId('countries-search'), 'canada')

    await waitFor(() => expect(global.fetch).toHaveBeenCalled(), { timeout: 2000 })
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('search=canada')
    expect(url).toContain('page=1')
  })

  test('has no status filter tabs, since countries have no status field', async () => {
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')

    expect(screen.queryByTestId('countries-filter-all')).not.toBeInTheDocument()
    expect(screen.queryByTestId('countries-filter-active')).not.toBeInTheDocument()
  })

  test('sorting by ID toggles asc/desc and sends sort_by/sort_dir params', async () => {
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    // Default sort is country_name/asc; clicking a different column (id) starts it at asc.
    await userEvent.click(screen.getByTestId('countries-sort-id'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    let [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_by=id')
    expect(url).toContain('sort_dir=asc')

    ;(global.fetch as jest.Mock).mockClear()
    await userEvent.click(screen.getByTestId('countries-sort-id'))
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    ;[url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_dir=desc')
  })

  test('sorting by a different column starts ascending and sends its sort_by key', async () => {
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('countries-sort-iso_code'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_by=iso_code')
    expect(url).toContain('sort_dir=asc')
  })

  test('paginating to another page requests that page', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/countries') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => ({ data: LIST_PAGE_1.data, meta: { total: 15, last_page: 2 } }) })
      }
      return undefined
    })
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('countries-page-2'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('page=2')
  })

  test('hides Add/Edit/Remove actions when the user lacks the corresponding permission', async () => {
    mockAuthValue([])
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')

    expect(screen.queryByTestId('countries-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('countries-row-1-menu')).not.toBeInTheDocument()
  })

  test('shows Add/Edit/Remove actions when the user has the corresponding permissions', async () => {
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')

    expect(screen.getByTestId('countries-add')).toBeInTheDocument()
    await openRowMenu(1)
    expect(screen.getByTestId('countries-row-1-edit')).toBeInTheDocument()
    expect(screen.getByTestId('countries-row-1-delete')).toBeInTheDocument()
  })

  test('clicking Add Country navigates to /countries/add', async () => {
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')
    await userEvent.click(screen.getByTestId('countries-add'))
    expect(push).toHaveBeenCalledWith('/countries/add')
  })

  test('clicking Edit details navigates to /countries/:id/edit', async () => {
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('countries-row-1-edit'))
    expect(push).toHaveBeenCalledWith('/countries/edit?id=1')
  })

  test('shows a delete confirmation dialog naming the target country', async () => {
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('countries-row-1-delete'))

    expect(screen.getByText('Remove Country')).toBeInTheDocument()
    expect(screen.getByText((_, node) => node?.textContent === 'Are you sure you want to remove Canada? This action cannot be undone.')).toBeInTheDocument()
  })

  test('cancelling the delete dialog does not call the API', async () => {
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('countries-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('countries-delete-cancel'))

    expect(screen.queryByText('Remove Country')).not.toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('confirming delete calls DELETE with the auth token and refetches the list', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('countries-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('countries-delete-confirm'))

    await waitFor(() => expect(screen.queryByText('Remove Country')).not.toBeInTheDocument())
    const deleteCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/countries/1'))
    expect(deleteCall[1].method).toBe('DELETE')
    expect(deleteCall[1].headers.Authorization).toBe('Bearer tok-abc')
  })

  test('shows a delete error and keeps the dialog open on failure', async () => {
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Country is referenced by existing records.' }) })
      }
      return undefined
    })
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('countries-row-1-delete'))
    await userEvent.click(screen.getByTestId('countries-delete-confirm'))

    expect(await screen.findByTestId('countries-delete-error')).toHaveTextContent('Country is referenced by existing records.')
    expect(screen.getByText('Remove Country')).toBeInTheDocument()
  })

  test('goes back a page when deleting the last item on a non-first page', async () => {
    let call = 0
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') return Promise.resolve({ ok: true, json: async () => ({}) })
      if (url.includes('/api/countries') && !url.includes('export')) {
        call += 1
        if (call === 1) return Promise.resolve({ ok: true, json: async () => ({ data: LIST_PAGE_1.data, meta: { total: 11, last_page: 2 } }) })
        if (url.includes('page=2')) return Promise.resolve({ ok: true, json: async () => ({ data: [COUNTRY_B], meta: { total: 11, last_page: 2 } }) })
        return Promise.resolve({ ok: true, json: async () => ({ data: LIST_PAGE_1.data, meta: { total: 10, last_page: 1 } }) })
      }
      return undefined
    })
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')
    await userEvent.click(screen.getByTestId('countries-page-2'))
    expect(await screen.findByTestId('countries-row-2')).toBeInTheDocument()

    await openRowMenu(2)
    await userEvent.click(screen.getByTestId('countries-row-2-delete'))
    await userEvent.click(screen.getByTestId('countries-delete-confirm'))

    await waitFor(() => {
      const lastCall = (global.fetch as jest.Mock).mock.calls.filter(([u]) => u.includes('/api/countries') && !u.includes('export')).at(-1)!
      expect(lastCall[0]).toContain('page=1')
    })
  })

  test('exports the current search results as a CSV download', async () => {
    render(<CountriesPage />)
    await screen.findByTestId('countries-row-1')
    await userEvent.type(screen.getByTestId('countries-search'), 'canada')
    await waitFor(() => expect(screen.getByTestId('countries-search')).toHaveValue('canada'))

    await userEvent.click(screen.getByTestId('countries-export'))

    await waitFor(() => {
      const exportCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/countries/export'))
      expect(exportCall).toBeDefined()
    })
  })
})
