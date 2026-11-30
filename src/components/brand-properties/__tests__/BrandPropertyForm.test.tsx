import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BrandPropertyForm from '../BrandPropertyForm'
import type { ApiBrandProperty } from '../BrandPropertyTypes'

const BRANDS = [
  { id: 1, title: 'Marriott International' },
  { id: 2, title: 'Hilton Worldwide' },
]

const COUNTRIES = [
  { id: 10, country_name: 'United States' },
  { id: 20, country_name: 'United Arab Emirates' },
]

const EDIT_PROPERTY: ApiBrandProperty = {
  id: 7,
  title: 'Grand Hyatt Dubai',
  brand_id: 2,
  property_type: 'Hotel',
  property_legal_name: 'Grand Hyatt Dubai LLC',
  address_1: '123 Sheikh Zayed Rd',
  address_2: 'Tower B',
  city: 'Dubai',
  state: 'Dubai',
  zip_code: '00000',
  country_id: 20,
  distance_from_airport: '12 km from DXB',
  status: true,
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/brands')) {
      return Promise.resolve({ ok: true, json: async () => ({ brands: BRANDS }) })
    }
    if (url.includes('/api/countries')) {
      return Promise.resolve({ ok: true, json: async () => ({ countries: COUNTRIES }) })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function waitForDropdowns() {
  await waitFor(() => expect(screen.getByTestId('brand-property-brand_id')).not.toBeDisabled())
  await waitFor(() => expect(screen.getByTestId('brand-property-country_id')).not.toBeDisabled())
}

async function fillRequired() {
  await userEvent.type(screen.getByTestId('brand-property-title'), 'Grand Hyatt Dubai')
}

describe('BrandPropertyForm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchDefault()
  })

  test('create mode starts blank, defaults status to Active, and shows "Add Property"', async () => {
    render(<BrandPropertyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForDropdowns()

    expect(screen.getByTestId('brand-property-title')).toHaveValue('')
    expect(screen.getByTestId('brand-property-status-active')).toHaveClass('bg-emerald-600')
    expect(screen.getByTestId('brand-property-submit')).toHaveTextContent('Add Property')
  })

  test('edit mode pre-fills every field from the property prop and shows "Save Changes"', async () => {
    render(<BrandPropertyForm property={EDIT_PROPERTY} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForDropdowns()

    expect(screen.getByTestId('brand-property-title')).toHaveValue('Grand Hyatt Dubai')
    expect(screen.getByTestId('brand-property-brand_id')).toHaveValue('2')
    expect(screen.getByTestId('brand-property-property_type')).toHaveValue('Hotel')
    expect(screen.getByTestId('brand-property-property_legal_name')).toHaveValue('Grand Hyatt Dubai LLC')
    expect(screen.getByTestId('brand-property-address_1')).toHaveValue('123 Sheikh Zayed Rd')
    expect(screen.getByTestId('brand-property-address_2')).toHaveValue('Tower B')
    expect(screen.getByTestId('brand-property-city')).toHaveValue('Dubai')
    expect(screen.getByTestId('brand-property-state')).toHaveValue('Dubai')
    expect(screen.getByTestId('brand-property-zip_code')).toHaveValue('00000')
    expect(screen.getByTestId('brand-property-country_id')).toHaveValue('20')
    expect(screen.getByTestId('brand-property-distance_from_airport')).toHaveValue('12 km from DXB')
    expect(screen.getByTestId('brand-property-submit')).toHaveTextContent('Save Changes')
  })

  test('falls back to the legacy propertyType field when property_type is absent', async () => {
    render(<BrandPropertyForm property={{ ...EDIT_PROPERTY, property_type: undefined, propertyType: 'Resort' }} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForDropdowns()

    expect(screen.getByTestId('brand-property-property_type')).toHaveValue('Resort')
  })

  test('the title field is required and capped at 150 characters; other text fields are optional', () => {
    render(<BrandPropertyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    const title = screen.getByTestId('brand-property-title')
    expect(title).toBeRequired()
    expect(title).toHaveAttribute('maxLength', '150')

    expect(screen.getByTestId('brand-property-property_type')).not.toBeRequired()
    expect(screen.getByTestId('brand-property-address_1')).not.toBeRequired()
  })

  test('populates the Brand and Country dropdowns from their respective APIs, with default placeholder options', async () => {
    render(<BrandPropertyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForDropdowns()

    expect(screen.getByRole('option', { name: '— Select a brand —' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Marriott International' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Hilton Worldwide' })).toBeInTheDocument()

    expect(screen.getByRole('option', { name: '— Select a country —' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'United States' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'United Arab Emirates' })).toBeInTheDocument()

    const [url] = (global.fetch as jest.Mock).mock.calls.find(([u]: [string]) => u.includes('/api/brands'))!
    expect(url).toContain('per_page=1000')
    expect(url).toContain('sort_by=title')
    expect(url).toContain('sort_dir=asc')
    const [countryUrl] = (global.fetch as jest.Mock).mock.calls.find(([u]: [string]) => u.includes('/api/countries'))!
    expect(countryUrl).toContain('per_page=1000')
    expect(countryUrl).toContain('sort_by=country_name')
    expect(countryUrl).toContain('sort_dir=asc')
  })

  test('disables the Brand and Country dropdowns while their lists are loading', () => {
    mockFetchDefault(() => new Promise(() => {}))
    render(<BrandPropertyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(screen.getByTestId('brand-property-brand_id')).toBeDisabled()
    expect(screen.getByTestId('brand-property-country_id')).toBeDisabled()
  })

  test('proceeds without brand/country options when both lookups fail', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/brands') || url.includes('/api/countries')) {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<BrandPropertyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForDropdowns()

    expect(screen.getByRole('option', { name: '— Select a brand —' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Marriott International' })).not.toBeInTheDocument()
    expect(screen.getByRole('option', { name: '— Select a country —' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'United States' })).not.toBeInTheDocument()
  })

  test('toggles status between Active and Inactive', async () => {
    render(<BrandPropertyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForDropdowns()

    await userEvent.click(screen.getByTestId('brand-property-status-inactive'))

    expect(screen.getByTestId('brand-property-status-inactive')).toHaveClass('bg-slate-500')
    expect(screen.getByTestId('brand-property-status-active')).not.toHaveClass('bg-emerald-600')
  })

  test('submits a POST with only the title populated, converting every blank optional field to null', async () => {
    const onSuccess = jest.fn()
    const created = { id: 42, title: 'Grand Hyatt Dubai', status: true }
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brand-properties') && options?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ brand_property: created }) })
      }
      return undefined
    })
    render(<BrandPropertyForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await waitForDropdowns()

    await fillRequired()
    await userEvent.click(screen.getByTestId('brand-property-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.includes('/api/brand-properties') && o?.method === 'POST')
    expect(JSON.parse(call[1].body)).toEqual({
      title: 'Grand Hyatt Dubai',
      brand_id: null,
      property_type: null,
      property_legal_name: null,
      address_1: null,
      address_2: null,
      city: null,
      state: null,
      zip_code: null,
      country_id: null,
      distance_from_airport: null,
      status: true,
    })
  })

  test('submits numeric brand_id/country_id and populated optional fields when filled in', async () => {
    const onSuccess = jest.fn()
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brand-properties') && options?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ brand_property: { id: 1 } }) })
      }
      return undefined
    })
    render(<BrandPropertyForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await waitForDropdowns()

    await fillRequired()
    await userEvent.selectOptions(screen.getByTestId('brand-property-brand_id'), '2')
    await userEvent.selectOptions(screen.getByTestId('brand-property-country_id'), '20')
    await userEvent.type(screen.getByTestId('brand-property-city'), 'Dubai')
    await userEvent.click(screen.getByTestId('brand-property-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalled())
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.includes('/api/brand-properties') && o?.method === 'POST')
    const body = JSON.parse(call[1].body)
    expect(body.brand_id).toBe(2)
    expect(body.country_id).toBe(20)
    expect(body.city).toBe('Dubai')
  })

  test('submits a PUT to the property id and calls onSuccess on edit', async () => {
    const onSuccess = jest.fn()
    const updated = { ...EDIT_PROPERTY, title: 'Grand Hyatt Dubai Renamed' }
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brand-properties/7') && options?.method === 'PUT') {
        return Promise.resolve({ ok: true, json: async () => ({ brand_property: updated }) })
      }
      return undefined
    })
    render(<BrandPropertyForm property={EDIT_PROPERTY} onSuccess={onSuccess} onCancel={jest.fn()} />)
    await waitForDropdowns()

    await userEvent.clear(screen.getByTestId('brand-property-title'))
    await userEvent.type(screen.getByTestId('brand-property-title'), 'Grand Hyatt Dubai Renamed')
    await userEvent.click(screen.getByTestId('brand-property-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(updated))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.includes('/api/brand-properties/7') && o?.method === 'PUT')
    expect(JSON.parse(call[1].body).title).toBe('Grand Hyatt Dubai Renamed')
  })

  test('falls back to camelCase brandProperty, then the raw body, when there is no brand_property key', async () => {
    const onSuccess = jest.fn()
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brand-properties') && options?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ brandProperty: { id: 1, title: 'X' } }) })
      }
      return undefined
    })
    render(<BrandPropertyForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await waitForDropdowns()
    await fillRequired()
    await userEvent.click(screen.getByTestId('brand-property-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({ id: 1, title: 'X' }))
  })

  test('shows the server error message on a failed create', async () => {
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brand-properties') && options?.method === 'POST') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'A property with this title already exists.' }) })
      }
      return undefined
    })
    render(<BrandPropertyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForDropdowns()
    await fillRequired()
    await userEvent.click(screen.getByTestId('brand-property-submit'))

    expect(await screen.findByTestId('brand-property-error')).toHaveTextContent('A property with this title already exists.')
  })

  test('falls back to a generic error message when the API gives none', async () => {
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brand-properties') && options?.method === 'POST') {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<BrandPropertyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForDropdowns()
    await fillRequired()
    await userEvent.click(screen.getByTestId('brand-property-submit'))

    expect(await screen.findByTestId('brand-property-error')).toHaveTextContent('Failed to create brand property.')
  })

  test('shows a generic update-failure message in edit mode', async () => {
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brand-properties/7') && options?.method === 'PUT') {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<BrandPropertyForm property={EDIT_PROPERTY} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForDropdowns()
    await userEvent.click(screen.getByTestId('brand-property-submit'))

    expect(await screen.findByTestId('brand-property-error')).toHaveTextContent('Failed to update brand property.')
  })

  test('shows a network error message when the request throws', async () => {
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brand-properties') && options?.method === 'POST') {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<BrandPropertyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForDropdowns()
    await fillRequired()
    await userEvent.click(screen.getByTestId('brand-property-submit'))

    expect(await screen.findByTestId('brand-property-error')).toHaveTextContent('Unable to reach the server. Please try again.')
  })

  test('calls onCancel when Cancel is clicked', async () => {
    const onCancel = jest.fn()
    render(<BrandPropertyForm onSuccess={jest.fn()} onCancel={onCancel} />)
    await userEvent.click(screen.getByTestId('brand-property-cancel'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  test('disables Cancel and Submit while the request is in flight', async () => {
    let resolveSubmit: (v: unknown) => void = () => {}
    mockFetchDefault((url, options) => {
      if (url.includes('/api/brand-properties') && options?.method === 'POST') {
        return new Promise((resolve) => { resolveSubmit = resolve })
      }
      return undefined
    })
    render(<BrandPropertyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForDropdowns()
    await fillRequired()
    await userEvent.click(screen.getByTestId('brand-property-submit'))

    expect(screen.getByTestId('brand-property-submit')).toBeDisabled()
    expect(screen.getByTestId('brand-property-cancel')).toBeDisabled()

    resolveSubmit({ ok: true, json: async () => ({ brand_property: EDIT_PROPERTY }) })
    await waitFor(() => expect(screen.getByTestId('brand-property-submit')).not.toBeDisabled())
  })
})
