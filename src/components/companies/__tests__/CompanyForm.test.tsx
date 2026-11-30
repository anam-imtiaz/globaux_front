import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CompanyForm from '../CompanyForm'
import type { ApiCompany } from '../CompanyTypes'
import { cachedFetch, invalidateCache } from '@/lib/fetchCache'

const EDIT_COMPANY: ApiCompany = {
  id: 7,
  title: 'Acme Corporation',
  status: true,
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

describe('CompanyForm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    invalidateCache()
    mockFetchDefault()
  })

  test('create mode starts blank, defaults status to Active, and shows "Add Company"', () => {
    render(<CompanyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(screen.getByTestId('company-title')).toHaveValue('')
    expect(screen.getByTestId('company-status-active')).toHaveClass('bg-emerald-600')
    expect(screen.getByTestId('company-submit')).toHaveTextContent('Add Company')
  })

  test('edit mode pre-fills fields from the company prop and shows "Save Changes"', () => {
    render(<CompanyForm company={EDIT_COMPANY} onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(screen.getByTestId('company-title')).toHaveValue('Acme Corporation')
    expect(screen.getByTestId('company-status-active')).toHaveClass('bg-emerald-600')
    expect(screen.getByTestId('company-submit')).toHaveTextContent('Save Changes')
  })

  test('toggles status between Active and Inactive', async () => {
    render(<CompanyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    await userEvent.click(screen.getByTestId('company-status-inactive'))

    expect(screen.getByTestId('company-status-inactive')).toHaveClass('bg-slate-500')
    expect(screen.getByTestId('company-status-active')).not.toHaveClass('bg-emerald-600')
  })

  test('the title field is required and capped at 150 characters', () => {
    render(<CompanyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    const title = screen.getByTestId('company-title')
    expect(title).toBeRequired()
    expect(title).toHaveAttribute('maxLength', '150')
  })

  test('submits a POST with title/status and calls onSuccess on create', async () => {
    const onSuccess = jest.fn()
    const created = { id: 42, title: 'New Co', status: true }
    mockFetchDefault((url) => {
      if (url.includes('/api/companies')) {
        return Promise.resolve({ ok: true, json: async () => ({ company: created }) })
      }
      return undefined
    })
    render(<CompanyForm onSuccess={onSuccess} onCancel={jest.fn()} />)

    await userEvent.type(screen.getByTestId('company-title'), 'New Co')
    await userEvent.click(screen.getByTestId('company-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/companies'))
    expect(call[1].method).toBe('POST')
    expect(JSON.parse(call[1].body)).toEqual({ title: 'New Co', status: true })
  })

  test('submits a PUT to the company id and calls onSuccess on edit', async () => {
    const onSuccess = jest.fn()
    const updated = { ...EDIT_COMPANY, title: 'Acme Corp Renamed' }
    mockFetchDefault((url) => {
      if (url.includes('/api/companies/7')) {
        return Promise.resolve({ ok: true, json: async () => ({ company: updated }) })
      }
      return undefined
    })
    render(<CompanyForm company={EDIT_COMPANY} onSuccess={onSuccess} onCancel={jest.fn()} />)

    await userEvent.clear(screen.getByTestId('company-title'))
    await userEvent.type(screen.getByTestId('company-title'), 'Acme Corp Renamed')
    await userEvent.click(screen.getByTestId('company-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(updated))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/companies/7'))
    expect(call[1].method).toBe('PUT')
    expect(JSON.parse(call[1].body)).toEqual({ title: 'Acme Corp Renamed', status: true })
  })

  test('falls back to the raw response body when there is no "company" key', async () => {
    const onSuccess = jest.fn()
    const created = { id: 42, title: 'New Co', status: true }
    mockFetchDefault((url) => {
      if (url.includes('/api/companies')) {
        return Promise.resolve({ ok: true, json: async () => created })
      }
      return undefined
    })
    render(<CompanyForm onSuccess={onSuccess} onCancel={jest.fn()} />)

    await userEvent.type(screen.getByTestId('company-title'), 'New Co')
    await userEvent.click(screen.getByTestId('company-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
  })

  test('shows the server error message on a failed create', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/companies')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'A company with this name already exists.' }) })
      }
      return undefined
    })
    render(<CompanyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    await userEvent.type(screen.getByTestId('company-title'), 'Duplicate Co')
    await userEvent.click(screen.getByTestId('company-submit'))

    expect(await screen.findByTestId('company-error')).toHaveTextContent('A company with this name already exists.')
  })

  test('falls back to a generic error message when the API gives none', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/companies')) {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<CompanyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    await userEvent.type(screen.getByTestId('company-title'), 'New Co')
    await userEvent.click(screen.getByTestId('company-submit'))

    expect(await screen.findByTestId('company-error')).toHaveTextContent('Failed to create company.')
  })

  test('shows a generic update-failure message in edit mode', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/companies/7')) {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<CompanyForm company={EDIT_COMPANY} onSuccess={jest.fn()} onCancel={jest.fn()} />)

    await userEvent.click(screen.getByTestId('company-submit'))

    expect(await screen.findByTestId('company-error')).toHaveTextContent('Failed to update company.')
  })

  test('shows a network error message when the request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/companies')) {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<CompanyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    await userEvent.type(screen.getByTestId('company-title'), 'New Co')
    await userEvent.click(screen.getByTestId('company-submit'))

    expect(await screen.findByTestId('company-error')).toHaveTextContent('Unable to reach the server. Please try again.')
  })

  test('invalidates the cached companies list on create, so other screens (e.g. Add Booking) refetch it', async () => {
    const onSuccess = jest.fn()
    const created = { id: 42, title: 'New Co', status: true }
    mockFetchDefault((url) => {
      if (url.includes('/api/companies')) {
        return Promise.resolve({ ok: true, json: async () => ({ company: created }) })
      }
      return undefined
    })

    // Simulate the Add Booking form having already cached the companies list.
    const staleFetcher = jest.fn().mockResolvedValue({ companies: [{ id: 1, title: 'Old Co' }] })
    await cachedFetch('/api/companies?per_page=1000', staleFetcher)
    expect(staleFetcher).toHaveBeenCalledTimes(1)

    render(<CompanyForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await userEvent.type(screen.getByTestId('company-title'), 'New Co')
    await userEvent.click(screen.getByTestId('company-submit'))
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))

    // A fresh fetch (as the Add Booking form would perform on next mount) must hit
    // the network again instead of returning the now-stale cached list.
    const freshFetcher = jest.fn().mockResolvedValue({ companies: [{ id: 1, title: 'Old Co' }, created] })
    await cachedFetch('/api/companies?per_page=1000', freshFetcher)
    expect(freshFetcher).toHaveBeenCalledTimes(1)
  })

  test('calls onCancel when Cancel is clicked', async () => {
    const onCancel = jest.fn()
    render(<CompanyForm onSuccess={jest.fn()} onCancel={onCancel} />)
    await userEvent.click(screen.getByTestId('company-cancel'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  test('disables Cancel and Submit while the request is in flight', async () => {
    let resolveSubmit: (v: unknown) => void = () => {}
    mockFetchDefault((url) => {
      if (url.includes('/api/companies')) {
        return new Promise((resolve) => { resolveSubmit = resolve })
      }
      return undefined
    })
    render(<CompanyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    await userEvent.type(screen.getByTestId('company-title'), 'New Co')
    await userEvent.click(screen.getByTestId('company-submit'))

    expect(screen.getByTestId('company-submit')).toBeDisabled()
    expect(screen.getByTestId('company-cancel')).toBeDisabled()

    resolveSubmit({ ok: true, json: async () => ({ company: EDIT_COMPANY }) })
    await waitFor(() => expect(screen.getByTestId('company-submit')).not.toBeDisabled())
  })
})
