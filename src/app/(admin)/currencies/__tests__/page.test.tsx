import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CurrenciesPage from '../page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

function mockAuthValue(permissions: string[] = ['currency.create', 'currency.edit', 'currency.delete']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
  })
}

const CURRENCY_A = { id: 1, name: 'US Dollar', currency_code: 'USD', rate: 1, created_at: '2026-01-01' }
const CURRENCY_B = { id: 2, name: 'Euro', currency_code: 'EUR', rate: 0.92, created_at: '2026-02-01' }

const LIST_PAGE_1 = { currencies: [CURRENCY_A, CURRENCY_B], meta: { total: 2, last_page: 1 } }

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/currencies/export')) {
      return Promise.resolve({ ok: true, text: async () => '"https://cdn.example.com/exports/currencies.csv"' })
    }
    if (url.includes('cdn.example.com')) {
      return Promise.resolve({ ok: true, blob: async () => new Blob(['csv']) })
    }
    if (url.includes('/api/currencies')) {
      return Promise.resolve({ ok: true, json: async () => LIST_PAGE_1 })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function openRowMenu(currencyId: number) {
  await userEvent.click(screen.getByTestId(`currencies-row-${currencyId}-menu`))
}

describe('CurrenciesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    mockAuthValue()
    mockFetchDefault()
  })

  test('loads and renders the currency list with an auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<CurrenciesPage />)

    expect(await screen.findByTestId('currencies-row-1')).toBeInTheDocument()
    expect(screen.getByTestId('currencies-row-2')).toBeInTheDocument()
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/currencies?')
    expect(url).toContain('page=1')
    expect(url).toContain('per_page=10')
    expect(url).toContain('sort_by=name')
    expect(url).toContain('sort_dir=asc')
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('falls back to data.data and top-level total/last_page when there is no "currencies" key or meta', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => ({ data: [CURRENCY_A], total: 1, last_page: 1 }) })
      }
      return undefined
    })
    render(<CurrenciesPage />)
    expect(await screen.findByTestId('currencies-row-1')).toBeInTheDocument()
  })

  test('handles a bare-array list response defensively', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => [CURRENCY_A] })
      }
      return undefined
    })
    render(<CurrenciesPage />)
    expect(await screen.findByTestId('currencies-row-1')).toBeInTheDocument()
  })

  test('normalizes a legacy currency_name field into name', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies') && !url.includes('export')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ currencies: [{ id: 9, currency_name: 'Japanese Yen', currency_code: 'JPY', rate: 150 }], meta: { total: 1, last_page: 1 } }),
        })
      }
      return undefined
    })
    render(<CurrenciesPage />)
    expect(await screen.findByTestId('currencies-row-9')).toHaveTextContent('Japanese Yen')
  })

  test('shows a fetch error banner with a working Retry button', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies') && !url.includes('export')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load currencies.' }) })
      }
      return undefined
    })
    render(<CurrenciesPage />)

    expect(await screen.findByTestId('currencies-fetch-error')).toHaveTextContent('Failed to load currencies.')

    mockFetchDefault()
    await userEvent.click(screen.getByTestId('currencies-fetch-retry'))

    await waitFor(() => expect(screen.queryByTestId('currencies-fetch-error')).not.toBeInTheDocument())
    expect(await screen.findByTestId('currencies-row-1')).toBeInTheDocument()
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies') && !url.includes('export')) {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<CurrenciesPage />)
    expect(await screen.findByTestId('currencies-fetch-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('debounces the search input and resets to page 1', async () => {
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.type(screen.getByTestId('currencies-search'), 'dollar')

    await waitFor(() => expect(global.fetch).toHaveBeenCalled(), { timeout: 2000 })
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('search=dollar')
    expect(url).toContain('page=1')
  })

  test('sorting by ID toggles asc/desc and sends sort_by/sort_dir params', async () => {
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    // Default sort is name/asc; clicking a different column (id) starts it at asc.
    await userEvent.click(screen.getByTestId('currencies-sort-id'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    let [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_by=id')
    expect(url).toContain('sort_dir=asc')

    ;(global.fetch as jest.Mock).mockClear()
    await userEvent.click(screen.getByTestId('currencies-sort-id'))
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    ;[url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_dir=desc')
  })

  test('clicking the already-active column (name) flips it to descending', async () => {
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('currencies-sort-name'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_by=name')
    expect(url).toContain('sort_dir=desc')
  })

  test('paginating to another page requests that page', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => ({ currencies: LIST_PAGE_1.currencies, meta: { total: 15, last_page: 2 } }) })
      }
      return undefined
    })
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('currencies-page-2'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('page=2')
  })

  test('hides Add/Edit/Remove actions when the user lacks the corresponding permission', async () => {
    mockAuthValue([])
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')

    expect(screen.queryByTestId('currencies-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('currencies-row-1-menu')).not.toBeInTheDocument()
  })

  test('shows Add/Edit/Remove actions when the user has the corresponding permissions', async () => {
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')

    expect(screen.getByTestId('currencies-add')).toBeInTheDocument()
    await openRowMenu(1)
    expect(screen.getByTestId('currencies-row-1-edit')).toBeInTheDocument()
    expect(screen.getByTestId('currencies-row-1-delete')).toBeInTheDocument()
  })

  test('clicking Add Currency navigates to /currencies/add', async () => {
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')
    await userEvent.click(screen.getByTestId('currencies-add'))
    expect(push).toHaveBeenCalledWith('/currencies/add')
  })

  test('clicking Edit details navigates to /currencies/edit?id=:id', async () => {
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('currencies-row-1-edit'))
    expect(push).toHaveBeenCalledWith('/currencies/edit?id=1')
  })

  test('shows a delete confirmation dialog naming the target currency', async () => {
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('currencies-row-1-delete'))

    expect(screen.getByText('Remove Currency')).toBeInTheDocument()
    expect(screen.getByText((_, node) => node?.textContent === 'Are you sure you want to remove US Dollar? This action cannot be undone.')).toBeInTheDocument()
  })

  test('cancelling the delete dialog does not call the API', async () => {
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('currencies-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('currencies-delete-cancel'))

    expect(screen.queryByText('Remove Currency')).not.toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('confirming delete calls DELETE with the auth token and refetches the list', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('currencies-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('currencies-delete-confirm'))

    await waitFor(() => expect(screen.queryByText('Remove Currency')).not.toBeInTheDocument())
    const deleteCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/currencies/1'))
    expect(deleteCall[1].method).toBe('DELETE')
    expect(deleteCall[1].headers.Authorization).toBe('Bearer tok-abc')
  })

  test('shows a delete error and keeps the dialog open on failure', async () => {
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Currency is in use.' }) })
      }
      return undefined
    })
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('currencies-row-1-delete'))
    await userEvent.click(screen.getByTestId('currencies-delete-confirm'))

    expect(await screen.findByTestId('currencies-delete-error')).toHaveTextContent('Currency is in use.')
    expect(screen.getByText('Remove Currency')).toBeInTheDocument()
  })

  test('goes back a page when deleting the last item on a non-first page', async () => {
    let call = 0
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') return Promise.resolve({ ok: true, json: async () => ({}) })
      if (url.includes('/api/currencies') && !url.includes('export')) {
        call += 1
        if (call === 1) return Promise.resolve({ ok: true, json: async () => ({ currencies: LIST_PAGE_1.currencies, meta: { total: 11, last_page: 2 } }) })
        if (url.includes('page=2')) return Promise.resolve({ ok: true, json: async () => ({ currencies: [CURRENCY_B], meta: { total: 11, last_page: 2 } }) })
        return Promise.resolve({ ok: true, json: async () => ({ currencies: LIST_PAGE_1.currencies, meta: { total: 10, last_page: 1 } }) })
      }
      return undefined
    })
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')
    await userEvent.click(screen.getByTestId('currencies-page-2'))
    expect(await screen.findByTestId('currencies-row-2')).toBeInTheDocument()

    await openRowMenu(2)
    await userEvent.click(screen.getByTestId('currencies-row-2-delete'))
    await userEvent.click(screen.getByTestId('currencies-delete-confirm'))

    await waitFor(() => {
      const lastCall = (global.fetch as jest.Mock).mock.calls.filter(([u]) => u.includes('/api/currencies') && !u.includes('export')).at(-1)!
      expect(lastCall[0]).toContain('page=1')
    })
  })

  test('exports the current search results as a CSV download', async () => {
    render(<CurrenciesPage />)
    await screen.findByTestId('currencies-row-1')
    await userEvent.type(screen.getByTestId('currencies-search'), 'dollar')
    await waitFor(() => expect(screen.getByTestId('currencies-search')).toHaveValue('dollar'))

    await userEvent.click(screen.getByTestId('currencies-export'))

    await waitFor(() => {
      const exportCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/currencies/export'))
      expect(exportCall).toBeDefined()
    })
  })
})
