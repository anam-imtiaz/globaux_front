import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BrandPropertiesPage from '../page'
import { useAuth } from '@/context/AuthContext'
import type { ApiBrandProperty } from '@/components/brand-properties/BrandPropertyTypes'

const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

function mockAuthValue(permissions: string[] = ['brand-properties.create', 'brand-properties.edit', 'brand-properties.delete']) {
  ;(useAuth as jest.Mock).mockReturnValue({
    hasPermission: (perm: string) => permissions.includes(perm),
    isSuperAdmin: false,
  })
}

const PROPERTY_A: ApiBrandProperty = { id: 1, title: 'Grand Hyatt Dubai', address_1: '1 Sheikh Zayed Rd', status: true, created_at: '2026-01-01' }
const PROPERTY_B: ApiBrandProperty = { id: 2, title: 'Ritz Carlton Riyadh', address_1: '2 King Fahd Rd', status: false, created_at: '2026-02-01' }

// 12 properties so server-side pagination (PER_PAGE=10) has a second page to test.
const MANY_PROPERTIES: ApiBrandProperty[] = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1,
  title: `Property ${String(i + 1).padStart(2, '0')}`,
  address_1: `${i + 1} Main St`,
  status: true,
  created_at: '2026-01-01',
}))

/** Body returned for GET /api/brand-properties?…; tests swap it with setListBody(). */
let listBody: unknown

function setListBody(body: unknown) {
  listBody = body
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/brand-properties/export')) {
      return Promise.resolve({ ok: true, text: async () => '"https://cdn.example.com/exports/brand-properties.csv"' })
    }
    if (url.includes('cdn.example.com')) {
      return Promise.resolve({ ok: true, blob: async () => new Blob(['csv']) })
    }
    if (url.includes('/api/brand-properties')) {
      return Promise.resolve({ ok: true, json: async () => listBody })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

function isListCall([u, o]: [string, RequestInit | undefined]) {
  return typeof u === 'string' && u.includes('/api/brand-properties?') && !o?.method
}

function listParams(url: string): URLSearchParams {
  return new URL(url, 'http://localhost').searchParams
}

function lastListParams(): URLSearchParams {
  const calls = (global.fetch as jest.Mock).mock.calls.filter(isListCall)
  return listParams(calls[calls.length - 1][0])
}

async function openRowMenu(id: number) {
  await userEvent.click(screen.getByTestId(`brand-properties-row-${id}-menu`))
}

async function goToPage2() {
  setListBody({ data: MANY_PROPERTIES.slice(0, 10), meta: { total: 12, last_page: 2 } })
  render(<BrandPropertiesPage />)
  await screen.findByTestId('brand-properties-row-1')
  setListBody({ data: MANY_PROPERTIES.slice(10), meta: { total: 12, last_page: 2 } })
  await userEvent.click(screen.getByTestId('brand-properties-page-2'))
  await screen.findByTestId('brand-properties-row-11')
}

describe('BrandPropertiesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    mockAuthValue()
    setListBody({ data: [PROPERTY_A, PROPERTY_B] })
    mockFetchDefault()
  })

  test('loads the first page with an auth token and the default server-side sort params', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<BrandPropertiesPage />)

    expect(await screen.findByTestId('brand-properties-row-1')).toBeInTheDocument()
    expect(screen.getByTestId('brand-properties-row-2')).toBeInTheDocument()
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    const params = listParams(url)
    expect(url).toContain('/api/brand-properties?')
    expect(params.get('page')).toBe('1')
    expect(params.get('per_page')).toBe('10')
    expect(params.get('sort_by')).toBe('title')
    expect(params.get('sort_dir')).toBe('asc')
    expect(params.has('search')).toBe(false)
    expect(params.has('status')).toBe(false)
    expect(options.headers.Authorization).toBe('Bearer tok-abc')
  })

  test('renders total/active/inactive stats from the API totals', async () => {
    setListBody({ data: [PROPERTY_A, PROPERTY_B], meta: { total: 57, last_page: 6 }, total_active: 40, total_inactive: 17 })
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')

    expect(screen.getByText('Total').closest('div')).toHaveTextContent('57')
    expect(screen.getByText('Active', { selector: 'p' }).closest('div')).toHaveTextContent('40')
    expect(screen.getByText('Inactive', { selector: 'p' }).closest('div')).toHaveTextContent('17')
    expect(screen.getByTestId('brand-properties-filter-active')).toHaveTextContent('(40)')
  })

  test('shows "—" for active/inactive when the API does not send totals', async () => {
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')

    expect(screen.getByText('Total').closest('div')).toHaveTextContent('2')
    expect(screen.getByText('Active', { selector: 'p' }).closest('div')).toHaveTextContent('—')
    expect(screen.getByText('Inactive', { selector: 'p' }).closest('div')).toHaveTextContent('—')
  })

  test('handles a bare-array list response defensively', async () => {
    setListBody([PROPERTY_A])
    render(<BrandPropertiesPage />)
    expect(await screen.findByTestId('brand-properties-row-1')).toBeInTheDocument()
  })

  test('falls back to brand_properties/brandProperties envelope keys', async () => {
    setListBody({ brand_properties: [PROPERTY_A] })
    render(<BrandPropertiesPage />)
    expect(await screen.findByTestId('brand-properties-row-1')).toBeInTheDocument()
  })

  test('shows a fetch error banner with a working Retry button', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/brand-properties') && !url.includes('export')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to load brand properties.' }) })
      }
      return undefined
    })
    render(<BrandPropertiesPage />)

    expect(await screen.findByTestId('brand-properties-fetch-error')).toHaveTextContent('Failed to load brand properties.')

    mockFetchDefault()
    await userEvent.click(screen.getByTestId('brand-properties-fetch-retry'))

    await waitFor(() => expect(screen.queryByTestId('brand-properties-fetch-error')).not.toBeInTheDocument())
    expect(await screen.findByTestId('brand-properties-row-1')).toBeInTheDocument()
  })

  test('shows a generic error when the request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/brand-properties') && !url.includes('export')) {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<BrandPropertiesPage />)
    expect(await screen.findByTestId('brand-properties-fetch-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('clicking a column header sends sort_by/sort_dir to the API, toggling direction', async () => {
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')

    // Title is the default (asc), so the first click flips it to desc.
    await userEvent.click(screen.getByTestId('brand-properties-sort-title'))
    await waitFor(() => expect(lastListParams().get('sort_dir')).toBe('desc'))
    expect(lastListParams().get('sort_by')).toBe('title')

    await userEvent.click(screen.getByTestId('brand-properties-sort-title'))
    await waitFor(() => expect(lastListParams().get('sort_dir')).toBe('asc'))
  })

  test.each(['id', 'status', 'created_at'])(
    'sorting by the %s column sends it as sort_by with sort_dir=asc',
    async (column) => {
      render(<BrandPropertiesPage />)
      await screen.findByTestId('brand-properties-row-1')

      await userEvent.click(screen.getByTestId(`brand-properties-sort-${column}`))
      await waitFor(() => expect(lastListParams().get('sort_by')).toBe(column))
      expect(lastListParams().get('sort_dir')).toBe('asc')
    },
  )

  test('renders rows in the order the API returns them, without re-sorting', async () => {
    setListBody({ data: [PROPERTY_B, PROPERTY_A] })
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')

    const rows = screen.getAllByText(/Dubai|Riyadh/)
    expect(rows[0]).toHaveTextContent('Ritz Carlton Riyadh')
    expect(rows[1]).toHaveTextContent('Grand Hyatt Dubai')
  })

  test('search is sent to the API once (debounced) and resets to page 1', async () => {
    await goToPage2()
    expect(lastListParams().get('page')).toBe('2')

    await userEvent.type(screen.getByTestId('brand-properties-search'), 'Hyatt')

    await waitFor(() => expect(lastListParams().get('search')).toBe('Hyatt'))
    expect(lastListParams().get('page')).toBe('1')
    const searchCalls = (global.fetch as jest.Mock).mock.calls.filter(
      (c) => isListCall(c) && listParams(c[0]).has('search'),
    )
    expect(searchCalls).toHaveLength(1)
  })

  test.each([
    ['active', '1'],
    ['inactive', '0'],
  ])('the %s filter sends status=%s to the API', async (f, status) => {
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')

    await userEvent.click(screen.getByTestId(`brand-properties-filter-${f}`))
    await waitFor(() => expect(lastListParams().get('status')).toBe(status))
    expect(lastListParams().get('page')).toBe('1')
  })

  test('paginates server-side using meta.last_page, requesting the chosen page', async () => {
    await goToPage2()

    expect(lastListParams().get('page')).toBe('2')
    expect(screen.getByTestId('brand-properties-row-12')).toBeInTheDocument()
    expect(screen.queryByTestId('brand-properties-row-1')).not.toBeInTheDocument()
    expect(screen.getByText('Showing 11–12 of 12 properties')).toBeInTheDocument()
  })

  test('changing the sort while on page 2 goes back to page 1 in a single request', async () => {
    await goToPage2()
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('brand-properties-sort-created_at'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const calls = (global.fetch as jest.Mock).mock.calls.filter(isListCall)
    expect(calls).toHaveLength(1)
    expect(listParams(calls[0][0]).get('page')).toBe('1')
    expect(listParams(calls[0][0]).get('sort_by')).toBe('created_at')
  })

  test('hides Add/Edit/Remove/Export actions when the user lacks the corresponding permission', async () => {
    mockAuthValue([])
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')

    expect(screen.queryByTestId('brand-properties-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('brand-properties-row-1-menu')).not.toBeInTheDocument()
    expect(screen.queryByTestId('brand-properties-export')).not.toBeInTheDocument()
  })

  test('shows Add/Edit/Remove/Export actions when the user has the corresponding permissions', async () => {
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')

    expect(screen.getByTestId('brand-properties-add')).toBeInTheDocument()
    expect(screen.getByTestId('brand-properties-export')).toBeInTheDocument()
    await openRowMenu(1)
    expect(screen.getByTestId('brand-properties-row-1-edit')).toBeInTheDocument()
    expect(screen.getByTestId('brand-properties-row-1-delete')).toBeInTheDocument()
  })

  test('export is gated on brand-properties.edit, not create/delete', async () => {
    mockAuthValue(['brand-properties.create', 'brand-properties.delete'])
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')

    expect(screen.queryByTestId('brand-properties-export')).not.toBeInTheDocument()
  })

  test('clicking Add Property navigates to /brand-properties/add', async () => {
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')
    await userEvent.click(screen.getByTestId('brand-properties-add'))
    expect(push).toHaveBeenCalledWith('/brand-properties/add')
  })

  test('clicking Edit details navigates to /brand-properties/:id/edit', async () => {
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('brand-properties-row-1-edit'))
    expect(push).toHaveBeenCalledWith('/brand-properties/edit?id=1')
  })

  test('shows a delete confirmation dialog naming the target property', async () => {
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('brand-properties-row-1-delete'))

    expect(screen.getByText('Remove Property')).toBeInTheDocument()
    expect(screen.getByText((_, node) => node?.textContent === 'Are you sure you want to remove Grand Hyatt Dubai? This action cannot be undone.')).toBeInTheDocument()
  })

  test('cancelling the delete dialog does not call the API', async () => {
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('brand-properties-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()

    await userEvent.click(screen.getByTestId('brand-properties-delete-cancel'))

    expect(screen.queryByText('Remove Property')).not.toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('confirming delete calls DELETE with the auth token, then refetches the current page', async () => {
    localStorage.setItem('gs_token', 'tok-abc')
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('brand-properties-row-1-delete'))
    ;(global.fetch as jest.Mock).mockClear()
    setListBody({ data: [PROPERTY_B] })

    await userEvent.click(screen.getByTestId('brand-properties-delete-confirm'))

    await waitFor(() => expect(screen.queryByText('Remove Property')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.queryByTestId('brand-properties-row-1')).not.toBeInTheDocument())
    expect(screen.getByTestId('brand-properties-row-2')).toBeInTheDocument()

    const calls = (global.fetch as jest.Mock).mock.calls
    const del = calls.find(([, o]) => o?.method === 'DELETE')
    expect(del[0]).toContain('/api/brand-properties/1')
    expect(del[1].headers.Authorization).toBe('Bearer tok-abc')
    expect(calls.some(isListCall)).toBe(true)
  })

  test('deleting the last row on page 2 steps back to page 1', async () => {
    setListBody({ data: MANY_PROPERTIES.slice(0, 10), meta: { total: 11, last_page: 2 } })
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')
    setListBody({ data: [MANY_PROPERTIES[10]], meta: { total: 11, last_page: 2 } })
    await userEvent.click(screen.getByTestId('brand-properties-page-2'))
    await screen.findByTestId('brand-properties-row-11')

    await openRowMenu(11)
    await userEvent.click(screen.getByTestId('brand-properties-row-11-delete'))
    setListBody({ data: MANY_PROPERTIES.slice(0, 10), meta: { total: 10, last_page: 1 } })
    await userEvent.click(screen.getByTestId('brand-properties-delete-confirm'))

    expect(await screen.findByTestId('brand-properties-row-1')).toBeInTheDocument()
    expect(lastListParams().get('page')).toBe('1')
  })

  test('shows a delete error and keeps the dialog open on failure', async () => {
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Cannot remove a property with bookings.' }) })
      }
      return undefined
    })
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('brand-properties-row-1-delete'))
    await userEvent.click(screen.getByTestId('brand-properties-delete-confirm'))

    expect(await screen.findByTestId('brand-properties-delete-error')).toHaveTextContent('Cannot remove a property with bookings.')
    expect(screen.getByText('Remove Property')).toBeInTheDocument()
    expect(screen.getByTestId('brand-properties-row-1')).toBeInTheDocument()
  })

  test('shows a network error on delete and keeps the dialog open', async () => {
    mockFetchDefault((url, options) => {
      if (options?.method === 'DELETE') return Promise.reject(new Error('network down'))
      return undefined
    })
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')
    await openRowMenu(1)
    await userEvent.click(screen.getByTestId('brand-properties-row-1-delete'))
    await userEvent.click(screen.getByTestId('brand-properties-delete-confirm'))

    expect(await screen.findByTestId('brand-properties-delete-error')).toHaveTextContent('Unable to reach the server.')
  })

  test('exports with the current search, status filter and sort', async () => {
    render(<BrandPropertiesPage />)
    await screen.findByTestId('brand-properties-row-1')
    await userEvent.type(screen.getByTestId('brand-properties-search'), 'Hyatt')
    await userEvent.click(screen.getByTestId('brand-properties-filter-active'))
    await userEvent.click(screen.getByTestId('brand-properties-sort-created_at'))

    await userEvent.click(screen.getByTestId('brand-properties-export'))

    await waitFor(() => {
      const exportCall = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/brand-properties/export'))
      expect(exportCall).toBeDefined()
      const params = listParams(exportCall[0])
      expect(params.get('search')).toBe('Hyatt')
      expect(params.get('status')).toBe('1')
      expect(params.get('sort_by')).toBe('created_at')
      expect(params.get('sort_dir')).toBe('asc')
    })
  })
})
