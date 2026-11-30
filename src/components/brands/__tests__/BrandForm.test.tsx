import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BrandForm from '../BrandForm'
import type { ApiBrand } from '../BrandTypes'

const PARENT_BRANDS: ApiBrand[] = [
  { id: 1, name: 'Marriott International', title: 'Marriott International', parent_id: null, status: true },
  { id: 2, name: 'Hilton Worldwide', title: 'Hilton Worldwide', parent_id: null, status: true },
]

const EDIT_BRAND: ApiBrand = {
  id: 2,
  name: 'Hilton Worldwide',
  title: 'Hilton Worldwide',
  parent_id: 1,
  status: true,
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/brands/parents')) {
      return Promise.resolve({ ok: true, json: async () => ({ data: PARENT_BRANDS }) })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function fillValid() {
  await userEvent.type(screen.getByTestId('brand-title'), 'Wyndham Hotels')
}

describe('BrandForm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchDefault()
  })

  test('create mode starts blank, defaults status to Active, and shows "Add Brand"', async () => {
    render(<BrandForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    expect(screen.getByTestId('brand-title')).toHaveValue('')
    expect(screen.getByTestId('brand-status-active')).toHaveClass('bg-emerald-600')
    expect(screen.getByTestId('brand-submit')).toHaveTextContent('Add Brand')
  })

  test('edit mode pre-fills fields from the brand prop and shows "Save Changes"', async () => {
    render(<BrandForm brand={EDIT_BRAND} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    expect(screen.getByTestId('brand-title')).toHaveValue('Hilton Worldwide')
    expect(screen.getByTestId('brand-parent_id')).toHaveValue('1')
    expect(screen.getByTestId('brand-submit')).toHaveTextContent('Save Changes')
  })

  test('the title field is required and capped at 100 characters', () => {
    render(<BrandForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    const title = screen.getByTestId('brand-title')
    expect(title).toBeRequired()
    expect(title).toHaveAttribute('maxLength', '100')
  })

  test('populates the Parent Brand dropdown from GET /api/brands/parents, with a default "None" option', async () => {
    render(<BrandForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    const urls = (global.fetch as jest.Mock).mock.calls.map(([u]) => u as string)
    expect(urls.some(u => u.endsWith('/api/brands/parents'))).toBe(true)
    expect(urls.some(u => /\/api\/brands(\?|$)/.test(u))).toBe(false)

    expect(screen.getByRole('option', { name: '— None (top-level brand) —' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Marriott International' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Hilton Worldwide' })).toBeInTheDocument()
  })

  test('excludes the brand itself from the Parent Brand dropdown when editing', async () => {
    render(<BrandForm brand={EDIT_BRAND} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    const urls = (global.fetch as jest.Mock).mock.calls.map(([u]) => u as string)
    expect(urls.some(u => u.endsWith('/api/brands/parents?include_inactive=1'))).toBe(true)

    expect(screen.getByRole('option', { name: 'Marriott International' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Hilton Worldwide' })).not.toBeInTheDocument()
  })

  test('disables the Parent Brand dropdown while brands are loading', () => {
    mockFetchDefault(() => new Promise(() => {}))
    render(<BrandForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(screen.getByTestId('brand-parent_id')).toBeDisabled()
  })

  test('proceeds without a parent list when the brands fetch fails', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/brands/parents')) {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<BrandForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    expect(screen.getByRole('option', { name: '— None (top-level brand) —' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Marriott International' })).not.toBeInTheDocument()
  })

  test('toggles status between Active and Inactive', async () => {
    render(<BrandForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    await userEvent.click(screen.getByTestId('brand-status-inactive'))

    expect(screen.getByTestId('brand-status-inactive')).toHaveClass('bg-slate-500')
    expect(screen.getByTestId('brand-status-active')).not.toHaveClass('bg-emerald-600')
  })

  test('submits a POST with name/title/parent_id/status and calls onSuccess on create', async () => {
    const onSuccess = jest.fn()
    const created = { id: 42, name: 'Wyndham Hotels', title: 'Wyndham Hotels', parent_id: null, status: true }
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brands') && options?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ brand: created }) })
      }
      return undefined
    })
    render(<BrandForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    await fillValid()
    await userEvent.click(screen.getByTestId('brand-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.includes('/api/brands') && o?.method === 'POST')
    expect(JSON.parse(call[1].body)).toEqual({ name: 'Wyndham Hotels', title: 'Wyndham Hotels', parent_id: null, status: true })
  })

  test('submits a numeric parent_id when a parent brand is selected', async () => {
    const onSuccess = jest.fn()
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brands') && options?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ brand: { id: 3 } }) })
      }
      return undefined
    })
    render(<BrandForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    await fillValid()
    await userEvent.selectOptions(screen.getByTestId('brand-parent_id'), '2')
    await userEvent.click(screen.getByTestId('brand-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalled())
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.includes('/api/brands') && o?.method === 'POST')
    expect(JSON.parse(call[1].body)).toEqual({ name: 'Wyndham Hotels', title: 'Wyndham Hotels', parent_id: 2, status: true })
  })

  test('submits a PUT to the brand id and calls onSuccess on edit', async () => {
    const onSuccess = jest.fn()
    const updated = { ...EDIT_BRAND, title: 'Hilton Worldwide Renamed' }
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brands/2') && options?.method === 'PUT') {
        return Promise.resolve({ ok: true, json: async () => ({ brand: updated }) })
      }
      return undefined
    })
    render(<BrandForm brand={EDIT_BRAND} onSuccess={onSuccess} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    await userEvent.clear(screen.getByTestId('brand-title'))
    await userEvent.type(screen.getByTestId('brand-title'), 'Hilton Worldwide Renamed')
    await userEvent.click(screen.getByTestId('brand-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(updated))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.includes('/api/brands/2') && o?.method === 'PUT')
    expect(JSON.parse(call[1].body)).toEqual({ name: 'Hilton Worldwide Renamed', title: 'Hilton Worldwide Renamed', parent_id: 1, status: true })
  })

  test('falls back to the raw response body when there is no "brand" key', async () => {
    const onSuccess = jest.fn()
    const created = { id: 42, title: 'Wyndham Hotels' }
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brands') && options?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => created })
      }
      return undefined
    })
    render(<BrandForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    await fillValid()
    await userEvent.click(screen.getByTestId('brand-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
  })

  test('shows the server error message on a failed create', async () => {
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brands') && options?.method === 'POST') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'A brand with this title already exists.' }) })
      }
      return undefined
    })
    render(<BrandForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    await fillValid()
    await userEvent.click(screen.getByTestId('brand-submit'))

    expect(await screen.findByTestId('brand-error')).toHaveTextContent('A brand with this title already exists.')
  })

  test('falls back to a generic error message when the API gives none', async () => {
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brands') && options?.method === 'POST') {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<BrandForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    await fillValid()
    await userEvent.click(screen.getByTestId('brand-submit'))

    expect(await screen.findByTestId('brand-error')).toHaveTextContent('Failed to create brand.')
  })

  test('shows a generic update-failure message in edit mode', async () => {
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brands/2') && options?.method === 'PUT') {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<BrandForm brand={EDIT_BRAND} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    await userEvent.click(screen.getByTestId('brand-submit'))

    expect(await screen.findByTestId('brand-error')).toHaveTextContent('Failed to update brand.')
  })

  test('shows a network error message when the request throws', async () => {
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brands') && options?.method === 'POST') {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<BrandForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    await fillValid()
    await userEvent.click(screen.getByTestId('brand-submit'))

    expect(await screen.findByTestId('brand-error')).toHaveTextContent('Unable to reach the server. Please try again.')
  })

  test('calls onCancel when Cancel is clicked', async () => {
    const onCancel = jest.fn()
    render(<BrandForm onSuccess={jest.fn()} onCancel={onCancel} />)
    await userEvent.click(screen.getByTestId('brand-cancel'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  test('disables Cancel and Submit while the request is in flight', async () => {
    let resolveSubmit: (v: unknown) => void = () => {}
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brands') && options?.method === 'POST') {
        return new Promise((resolve) => { resolveSubmit = resolve })
      }
      return undefined
    })
    render(<BrandForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('brand-parent_id')).not.toBeDisabled())

    await fillValid()
    await userEvent.click(screen.getByTestId('brand-submit'))

    expect(screen.getByTestId('brand-submit')).toBeDisabled()
    expect(screen.getByTestId('brand-cancel')).toBeDisabled()

    resolveSubmit({ ok: true, json: async () => ({ brand: EDIT_BRAND }) })
    await waitFor(() => expect(screen.getByTestId('brand-submit')).not.toBeDisabled())
  })
})
