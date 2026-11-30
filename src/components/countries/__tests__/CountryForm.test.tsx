import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CountryForm from '../CountryForm'
import type { ApiCountry } from '../CountryTypes'

const EDIT_COUNTRY: ApiCountry = {
  id: 7,
  country_name: 'United States',
  iso_code: 'US',
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function fillValid() {
  await userEvent.type(screen.getByTestId('country-country_name'), 'United States')
  await userEvent.type(screen.getByTestId('country-iso_code'), 'US')
}

describe('CountryForm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchDefault()
  })

  test('create mode starts blank and shows "Add Country"', () => {
    render(<CountryForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(screen.getByTestId('country-country_name')).toHaveValue('')
    expect(screen.getByTestId('country-iso_code')).toHaveValue('')
    expect(screen.getByTestId('country-submit')).toHaveTextContent('Add Country')
  })

  test('edit mode pre-fills fields from the country prop and shows "Save Changes"', () => {
    render(<CountryForm country={EDIT_COUNTRY} onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(screen.getByTestId('country-country_name')).toHaveValue('United States')
    expect(screen.getByTestId('country-iso_code')).toHaveValue('US')
    expect(screen.getByTestId('country-submit')).toHaveTextContent('Save Changes')
  })

  test('the country name field is required and capped at 100 characters', () => {
    render(<CountryForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    const name = screen.getByTestId('country-country_name')
    expect(name).toBeRequired()
    expect(name).toHaveAttribute('maxLength', '100')
  })

  test('the ISO code field is required, capped at 3 characters, and uppercases input as you type', async () => {
    render(<CountryForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    const iso = screen.getByTestId('country-iso_code')
    expect(iso).toBeRequired()
    expect(iso).toHaveAttribute('maxLength', '3')

    await userEvent.type(iso, 'us')
    expect(iso).toHaveValue('US')
  })

  test('rejects an ISO code that is too short', async () => {
    render(<CountryForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await userEvent.type(screen.getByTestId('country-country_name'), 'Freedonia')
    await userEvent.type(screen.getByTestId('country-iso_code'), 'F')
    await userEvent.click(screen.getByTestId('country-submit'))

    expect(await screen.findByTestId('country-error')).toHaveTextContent('ISO code must be 2 or 3 letters (e.g. US or USA).')
    expect(global.fetch).not.toHaveBeenCalledWith(expect.stringContaining('/api/countries'), expect.objectContaining({ method: 'POST' }))
  })

  test('accepts a 3-letter ISO code at the maxLength boundary', async () => {
    const onSuccess = jest.fn()
    mockFetchDefault((url) => {
      if (url.includes('/api/countries')) {
        return Promise.resolve({ ok: true, json: async () => ({ country: { id: 1, country_name: 'Freedonia', iso_code: 'USA' } }) })
      }
      return undefined
    })
    render(<CountryForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await userEvent.type(screen.getByTestId('country-country_name'), 'Freedonia')
    await userEvent.type(screen.getByTestId('country-iso_code'), 'USA')
    await userEvent.click(screen.getByTestId('country-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalled())
    expect(screen.queryByTestId('country-error')).not.toBeInTheDocument()
  })

  test('accepts a 2-letter ISO code', async () => {
    const onSuccess = jest.fn()
    mockFetchDefault((url) => {
      if (url.includes('/api/countries')) {
        return Promise.resolve({ ok: true, json: async () => ({ country: { id: 1, country_name: 'Freedonia', iso_code: 'FR' } }) })
      }
      return undefined
    })
    render(<CountryForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await userEvent.type(screen.getByTestId('country-country_name'), 'Freedonia')
    await userEvent.type(screen.getByTestId('country-iso_code'), 'FR')
    await userEvent.click(screen.getByTestId('country-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalled())
  })

  test('submits a POST with country_name and uppercased iso_code, and calls onSuccess on create', async () => {
    const onSuccess = jest.fn()
    const created = { id: 42, country_name: 'Freedonia', iso_code: 'FRD' }
    mockFetchDefault((url) => {
      if (url.includes('/api/countries')) {
        return Promise.resolve({ ok: true, json: async () => ({ country: created }) })
      }
      return undefined
    })
    render(<CountryForm onSuccess={onSuccess} onCancel={jest.fn()} />)

    await userEvent.type(screen.getByTestId('country-country_name'), 'Freedonia')
    await userEvent.type(screen.getByTestId('country-iso_code'), 'frd')
    await userEvent.click(screen.getByTestId('country-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/countries'))
    expect(call[1].method).toBe('POST')
    expect(JSON.parse(call[1].body)).toEqual({ country_name: 'Freedonia', iso_code: 'FRD' })
  })

  test('submits a PUT to the country id and calls onSuccess on edit', async () => {
    const onSuccess = jest.fn()
    const updated = { ...EDIT_COUNTRY, country_name: 'United States of America' }
    mockFetchDefault((url) => {
      if (url.includes('/api/countries/7')) {
        return Promise.resolve({ ok: true, json: async () => ({ country: updated }) })
      }
      return undefined
    })
    render(<CountryForm country={EDIT_COUNTRY} onSuccess={onSuccess} onCancel={jest.fn()} />)

    await userEvent.clear(screen.getByTestId('country-country_name'))
    await userEvent.type(screen.getByTestId('country-country_name'), 'United States of America')
    await userEvent.click(screen.getByTestId('country-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(updated))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/countries/7'))
    expect(call[1].method).toBe('PUT')
    expect(JSON.parse(call[1].body)).toEqual({ country_name: 'United States of America', iso_code: 'US' })
  })

  test('falls back to the raw response body when there is no "country" key', async () => {
    const onSuccess = jest.fn()
    const created = { id: 42, country_name: 'Freedonia', iso_code: 'FR' }
    mockFetchDefault((url) => {
      if (url.includes('/api/countries')) {
        return Promise.resolve({ ok: true, json: async () => created })
      }
      return undefined
    })
    render(<CountryForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('country-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
  })

  test('shows the server error message on a failed create', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/countries')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'A country with this ISO code already exists.' }) })
      }
      return undefined
    })
    render(<CountryForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('country-submit'))

    expect(await screen.findByTestId('country-error')).toHaveTextContent('A country with this ISO code already exists.')
  })

  test('falls back to a generic error message when the API gives none', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/countries')) {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<CountryForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('country-submit'))

    expect(await screen.findByTestId('country-error')).toHaveTextContent('Failed to create country.')
  })

  test('shows a generic update-failure message in edit mode', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/countries/7')) {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<CountryForm country={EDIT_COUNTRY} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await userEvent.click(screen.getByTestId('country-submit'))

    expect(await screen.findByTestId('country-error')).toHaveTextContent('Failed to update country.')
  })

  test('shows a network error message when the request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/countries')) {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<CountryForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('country-submit'))

    expect(await screen.findByTestId('country-error')).toHaveTextContent('Unable to reach the server. Please try again.')
  })

  test('calls onCancel when Cancel is clicked', async () => {
    const onCancel = jest.fn()
    render(<CountryForm onSuccess={jest.fn()} onCancel={onCancel} />)
    await userEvent.click(screen.getByTestId('country-cancel'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  test('disables Cancel and Submit while the request is in flight', async () => {
    let resolveSubmit: (v: unknown) => void = () => {}
    mockFetchDefault((url) => {
      if (url.includes('/api/countries')) {
        return new Promise((resolve) => { resolveSubmit = resolve })
      }
      return undefined
    })
    render(<CountryForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('country-submit'))

    expect(screen.getByTestId('country-submit')).toBeDisabled()
    expect(screen.getByTestId('country-cancel')).toBeDisabled()

    resolveSubmit({ ok: true, json: async () => ({ country: EDIT_COUNTRY }) })
    await waitFor(() => expect(screen.getByTestId('country-submit')).not.toBeDisabled())
  })
})
