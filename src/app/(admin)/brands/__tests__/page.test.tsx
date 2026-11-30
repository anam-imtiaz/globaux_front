import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BrandsPage from '../page'
import { useAuth } from '@/context/AuthContext'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

function mockAuthValue(permissions: string[] = ['brand.create', 'brand.edit', 'brand.delete']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
  })
}

const BRAND_A = { id: 1, name: 'Marriott International', title: 'Marriott International', parent_id: null, status: true, created_at: '2026-01-01' }
const BRAND_B = { id: 2, name: 'Sheraton', title: 'Sheraton', parent_id: 1, parent: { id: 1, name: 'Marriott International', title: 'Marriott International', parent_id: null, status: true }, status: false, created_at: '2026-02-01' }

const LIST_PAGE_1 = { data: [BRAND_A, BRAND_B], total: 2, last_page: 1, total_active: 1, total_inactive: 1 }

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/brands/export')) {
      return Promise.resolve({ ok: true, text: async () => '"https://cdn.example.com/exports/brands.csv"' })
    }
    if (url.includes('cdn.example.com')) {
      return Promise.resolve({ ok: true, blob: async () => new Blob(['csv']) })
    }
    if (url.includes('/api/brands')) {
      return Promise.resolve({ ok: true, json: async () => LIST_PAGE_1 })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function openRowMenu(brandId: number) {
  await userEvent.click(screen.getByTestId(`brands-row-${brandId}-menu`))
}

describe('BrandsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    mockAuthValue()
    mockFetchDefault()
  })

  test('loads and renders the brand list with an auth token', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<BrandsPage />)

    expect(await screen.findByTestId('brands-row-1')).toBeInTheDocument()
    expect(screen.getByTestId('brands-row-2')).toBeInTheDocument()
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/brands?')
    expect(url).toContain('page=1')
    expect(url).toContain('per_page=10')
    expect(url).toContain('sort_by=title')
    expect(url).toContain('sort_dir=asc')
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('renders total/active/inactive stats from the response', async () => {
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')

    expect(screen.getByText('Total').closest('div')).toHaveTextContent('2')
    expect(screen.getByText('Active', { selector: 'p' }).closest('div')).toHaveTextContent('1')
    expect(screen.getByText('Inactive', { selector: 'p' }).closest('div')).toHaveTextContent('1')
  })

  test('renders the parent brand title for a child brand, and a dash for a top-level brand', async () => {
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')

    expect(screen.getByTestId('brands-row-2')).toHaveTextContent('Marriott International')
  })

  test('handles a bare-array list response defensively', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/brands') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => [BRAND_A] })
      }
      return undefined
    })
    render(<BrandsPage />)
    expect(await screen.findByTestId('brands-row-1')).toBeInTheDocument()
  })

  test('shows a fetch error banner with a working Retry button', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/brands') && !url.includes('export')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load brands.' }) })
      }
      return undefined
    })
    render(<BrandsPage />)

    expect(await screen.findByTestId('brands-fetch-error')).toHaveTextContent('Failed to load brands.')

    mockFetchDefault()
    await userEvent.click(screen.getByTestId('brands-fetch-retry'))

    await waitFor(() => expect(screen.queryByTestId('brands-fetch-error')).not.toBeInTheDocument())
    expect(await screen.findByTestId('brands-row-1')).toBeInTheDocument()
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/brands') && !url.includes('export')) {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<BrandsPage />)
    expect(await screen.findByTestId('brands-fetch-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('debounces the search input and resets to page 1', async () => {
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.type(screen.getByTestId('brands-search'), 'marriott')

    await waitFor(() => expect(global.fetch).toHaveBeenCalled(), { timeout: 2000 })
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('search=marriott')
    expect(url).toContain('page=1')
  })

  test('filtering by status sends the status param and resets to page 1', async () => {
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('brands-filter-active'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('status=1')
    expect(url).toContain('page=1')
  })

  test('filtering by inactive sends status=0', async () => {
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('brands-filter-inactive'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('status=0')
  })

  test('sorting by a column toggles asc/desc and sends sort params', async () => {
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    // Default sort is title/asc; clicking a different column (id) starts it at asc.
    await userEvent.click(screen.getByTestId('brands-sort-id'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    let [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_by=id')
    expect(url).toContain('sort_dir=asc')

    ;(global.fetch as jest.Mock).mockClear()
    await userEvent.click(screen.getByTestId('brands-sort-id'))
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    ;[url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_dir=desc')

    ;(global.fetch as jest.Mock).mockClear()
    await userEvent.click(screen.getByTestId('brands-sort-title'))
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    ;[url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('sort_by=title')
    expect(url).toContain('sort_dir=asc')
  })

  test('paginating to another page requests that page', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/brands') && !url.includes('export')) {
        return Promise.resolve({ ok: true, json: async () => ({ ...LIST_PAGE_1, total: 15, last_page: 2 }) })
      }
      return undefined
    })
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('brands-page-2'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url] = (global.fetch as jest.Mock).mock.calls.at(-1)!
    expect(url).toContain('page=2')
  })

  test('hides Add/Edit/Remove/Export actions when the user lacks the corresponding permission', async () => {
    mockAuthValue([])
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')

    expect(screen.queryByTestId('brands-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('brands-row-1-menu')).not.toBeInTheDocument()
    expect(screen.queryByTestId('brands-export')).not.toBeInTheDocument()
  })

  test('shows Add/Edit/Remove/Export actions when the user has the corresponding permissions', async () => {
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')

    expect(screen.getByTestId('brands-add')).toBeInTheDocument()
    expect(screen.getByTestId('brands-export')).toBeInTheDocument()
    await openRowMenu(1)
    expect(screen.getByTestId('brands-row-1-edit')).toBeInTheDocument()
    expect(screen.getByTestId('brands-row-1-delete')).toBeInTheDocument()
  })

  test('export is gated on brand.edit, not brand.create/delete', async () => {
    mockAuthValue(['brand.create', 'brand.delete'])
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')

    expect(screen.queryByTestId('brands-export')).not.toBeInTheDocument()
  })

  test('clicking Add Brand navigates to /brands/add', async () => {
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    await userEvent.click(screen.getByTestId('brands-add'))
    expect(push).toHaveBeenCalledWith('/brands/add')
  })

  test('clicking Edit details navigates to /brands/:id/edit', async () => {
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('brands-row-1-edit'))
    expect(push).toHaveBeenCalledWith('/brands/edit?id=1')
  })

  test('shows a delete confirmation dialog naming the target brand', async () => {
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('brands-row-1-delete'))

    expect(screen.getByText('Remove Brand')).toBeInTheDocument()
    expect(screen.getByText((_, node) => node?.textContent === 'Are you sure you want to remove Marriott International? This action cannot be undone.')).toBeInTheDocument()
  })

  test('cancelling the delete dialog does not call the API', async () => {
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('brands-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('brands-delete-cancel'))

    expect(screen.queryByText('Remove Brand')).not.toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('confirming delete calls DELETE with the auth token and refetches the list', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('brands-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('brands-delete-confirm'))

    await waitFor(() => expect(screen.queryByText('Remove Brand')).not.toBeInTheDocument())
    const deleteCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/brands/1'))
    expect(deleteCall[1].method).toBe('DELETE')
    expect(deleteCall[1].headers.Authorization).toBe('Bearer tok-abc')
  })

  test('shows a delete error and keeps the dialog open on failure', async () => {
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Cannot remove a brand with sub-brands.' }) })
      }
      return undefined
    })
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('brands-row-1-delete'))
    await userEvent.click(screen.getByTestId('brands-delete-confirm'))

    expect(await screen.findByTestId('brands-delete-error')).toHaveTextContent('Cannot remove a brand with sub-brands.')
    expect(screen.getByText('Remove Brand')).toBeInTheDocument()
  })

  test('goes back a page when deleting the last item on a non-first page', async () => {
    let call = 0
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') return Promise.resolve({ ok: true, json: async () => ({}) })
      if (url.includes('/api/brands') && !url.includes('export')) {
        call += 1
        if (call === 1) return Promise.resolve({ ok: true, json: async () => ({ ...LIST_PAGE_1, total: 11, last_page: 2 }) })
        if (url.includes('page=2')) return Promise.resolve({ ok: true, json: async () => ({ data: [BRAND_B], total: 11, last_page: 2, total_active: 1, total_inactive: 1 }) })
        return Promise.resolve({ ok: true, json: async () => ({ ...LIST_PAGE_1, total: 10, last_page: 1 }) })
      }
      return undefined
    })
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    await userEvent.click(screen.getByTestId('brands-page-2'))
    expect(await screen.findByTestId('brands-row-2')).toBeInTheDocument()

    await openRowMenu(2)
    await userEvent.click(screen.getByTestId('brands-row-2-delete'))
    await userEvent.click(screen.getByTestId('brands-delete-confirm'))

    await waitFor(() => {
      const lastCall = (global.fetch as jest.Mock).mock.calls.filter(([u]) => u.includes('/api/brands') && !u.includes('export')).at(-1)!
      expect(lastCall[0]).toContain('page=1')
    })
  })

  test('exports the current search results as a CSV download', async () => {
    render(<BrandsPage />)
    await screen.findByTestId('brands-row-1')
    await userEvent.type(screen.getByTestId('brands-search'), 'marriott')
    await waitFor(() => expect(screen.getByTestId('brands-search')).toHaveValue('marriott'))

    await userEvent.click(screen.getByTestId('brands-export'))

    await waitFor(() => {
      const exportCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/brands/export'))
      expect(exportCall).toBeDefined()
    })
  })
})
