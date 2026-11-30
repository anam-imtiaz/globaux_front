import { render, screen, waitFor, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BookingForm from '../BookingForm'
import type { ApiBooking } from '../BookingTypes'
import { invalidateCache } from '@/lib/fetchCache'

const BRANDS = [
  { id: 1, name: 'Acme', title: 'Acme', parent_id: null },
  { id: 2, name: 'Acme Sub', title: 'Acme Sub', parent_id: 1 },
]
const PROPERTIES = [{ id: 10, title: 'Acme Tower', address_1: '1 Main St', city: 'Metropolis', state: 'NY', zip_code: '10001', country_id: 1 }]
const COUNTRIES = [{ id: 1, country_name: 'USA' }]
const ASSOCIATES = [
  { id: 5, name: 'Assoc A', first_name: 'Assoc', last_name: 'A' },
  { id: 6, name: 'Assoc B', first_name: 'Assoc', last_name: 'B' },
]
const CURRENCIES = [{ id: 1, name: 'USD', currency_name: 'US Dollar', currency_code: 'USD' }]
const COMPANIES = [{ id: 1, title: 'CompanyA' }]
const REVENUE_TYPES = [{ id: 1, name: 'Sponsorship', title: 'Sponsorship' }]
const LEADERSHIP = [{ id: 1, name: 'LeadA', title: 'LeadA' }]

const EDIT_BOOKING: ApiBooking = {
  id: 42,
  title: 'Existing Booking',
  status: 1,
  brand_id: 1,
  property_id: 10,
  currency_id: 1,
  company_id: 1,
  program_name: 'Existing Program',
  program_term: 'Master',
  start_date: '2026-01-01',
  end_date: '2026-01-10',
  sales_contact: 'Sal Es',
  sales_phone: '5550000001',
  sales_email: 'sal@example.com',
  accountant_contact: 'Ann Acct',
  accountant_phone: '5550000002',
  accountant_email: 'ann@example.com',
  advance_invoice: 'true',
  percent_fee: '10',
  booking_items: [{ book_item: '1', quantity: '2', contracted_rate: '100', commissionable_rate: '90' } as any],
  associate_items: [{ associate_id: '5', associate_split: '100', gs_leadership: '1' } as any],
  documents: [],
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  const resolve = (url: string, options?: RequestInit): Promise<unknown> => {
    const override = overrides?.(url, options)
    if (override) return override
    // Mirror the real /api/brands/parents: the top-level subset of whatever
    // /api/brands returns (so overrides of /api/brands flow through to it).
    if (url.includes('/api/brands/parents')) {
      return (resolve('/api/brands?per_page=7000') as Promise<{ json: () => Promise<{ brands?: typeof BRANDS }> }>)
        .then(r => r.json())
        .then(d => ({ ok: true, json: async () => ({ data: (d.brands ?? []).filter(b => b.parent_id === null) }) }))
    }
    if (url.includes('/api/brands')) return Promise.resolve({ ok: true, json: async () => ({ brands: BRANDS }) })
    if (url.includes('/api/countries')) return Promise.resolve({ ok: true, json: async () => ({ countries: COUNTRIES }) })
    if (url.includes('/api/users?role=associate')) return Promise.resolve({ ok: true, json: async () => ({ users: ASSOCIATES }) })
    if (url.includes('/api/currencies')) return Promise.resolve({ ok: true, json: async () => ({ currencies: CURRENCIES }) })
    if (url.includes('/api/companies')) return Promise.resolve({ ok: true, json: async () => ({ companies: COMPANIES }) })
    if (url.includes('/api/revenue-types')) return Promise.resolve({ ok: true, json: async () => ({ revenue_types: REVENUE_TYPES }) })
    if (url.includes('/api/leaderships')) return Promise.resolve({ ok: true, json: async () => ({ leaderships: LEADERSHIP }) })
    if (url.includes('/sub-brands/')) return Promise.resolve({ ok: true, json: async () => ({ properties: PROPERTIES }) })
    if (url.endsWith('/api/events') && (!options || !options.method)) {
      return Promise.resolve({ ok: true, json: async () => ([]) })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }
  global.fetch = jest.fn(resolve) as unknown as typeof fetch
}

async function goToStep(title: string) {
  await userEvent.click(screen.getByTitle(title))
}

/** The Brand select only renders on the "Brand Details" step, so jump there (the step
 *  indicator is present on every step) to observe when the parallel reference-data fetch
 *  (brands/countries/associates/currencies/companies/revenue-types/leaderships) resolves. */
async function waitForRefDataLoaded() {
  await goToStep('Brand Details')
  await waitFor(() => expect(screen.getByTestId('booking-brand_id')).not.toBeDisabled())
}

async function clickNext() {
  await userEvent.click(screen.getByTestId('booking-next'))
}

async function fillBrandAndProperty() {
  await userEvent.selectOptions(screen.getByTestId('booking-brand_id'), '1')
  await waitFor(() => expect(screen.getByTestId('booking-property_id')).not.toBeDisabled())
  await userEvent.selectOptions(screen.getByTestId('booking-property_id'), '10')
}

async function pickToday(testId: string) {
  await userEvent.click(screen.getByTestId(testId))
  await userEvent.click(screen.getByTestId(`${testId}-today`))
}

async function fillBookingDetailsStep() {
  await userEvent.selectOptions(screen.getByTestId('booking-currency_id'), '1')
  await userEvent.selectOptions(screen.getByTestId('booking-company_id'), '1')
  await userEvent.selectOptions(screen.getByTestId('booking-program_term'), 'Master')
  await pickToday('booking-start_date')
  await pickToday('booking-end_date')
  await userEvent.type(screen.getByTestId('booking-sales_contact'), 'Sal Es')
  await userEvent.type(screen.getByTestId('booking-sales_phone'), '5550000001')
  await userEvent.type(screen.getByTestId('booking-sales_email'), 'sal@example.com')
  await userEvent.type(screen.getByTestId('booking-accountant_contact'), 'Ann Acct')
  await userEvent.type(screen.getByTestId('booking-accountant_phone'), '5550000002')
  await userEvent.type(screen.getByTestId('booking-accountant_email'), 'ann@example.com')
  await userEvent.selectOptions(screen.getByTestId('booking-advance_invoice'), 'true')
}

async function fillFirstRevenueRow() {
  await userEvent.selectOptions(screen.getAllByTestId(/^booking-item-.*-book_item$/)[0], '1')
  await userEvent.type(screen.getAllByTestId(/^booking-item-.*-quantity$/)[0], '2')
}

async function fillSingleAssociateAt100() {
  await userEvent.selectOptions(screen.getAllByTestId(/^booking-associate-.*-associate_id$/)[0], '5')
  await userEvent.type(screen.getAllByTestId(/^booking-associate-.*-associate_split$/)[0], '100')
}

/** Fills every required field across all 6 steps via direct step-indicator jumps
 *  (steps are freely clickable) rather than clicking Next through each gate. */
async function fillEntireForm({ withFile = true }: { withFile?: boolean } = {}) {
  await userEvent.type(screen.getByTestId('booking-title'), 'New Program')
  await waitForRefDataLoaded()
  await fillBrandAndProperty()
  await goToStep('Booking Details')
  await fillBookingDetailsStep()
  await goToStep('Revenue')
  await userEvent.type(screen.getByTestId('booking-placement_fee'), '10')
  await fillFirstRevenueRow()
  await goToStep('Associates')
  await fillSingleAssociateAt100()
  await goToStep('Documents')
  if (withFile) {
    const file = new File(['contents'], 'contract.pdf', { type: 'application/pdf' })
    await userEvent.upload(screen.getByTestId('booking-file-input'), file)
  }
}

// These tests drive many sequential interactions across all 6 form steps (typing,
// selecting, uploads) — the default 5s per-test timeout is too tight under parallel
// test-suite load, independent of any application bug.
jest.setTimeout(20000)

describe('BookingForm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    invalidateCache()
    mockFetchDefault()
  })

  test('renders the Basic Info step first with a required Program Name field', async () => {
    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    expect(screen.getByText('Step 1 of 6 — Basic Info')).toBeInTheDocument()
    expect(screen.getByTestId('booking-title')).toBeInTheDocument()
  })

  test('re-fetches reference data on every mount instead of serving a stale cached brand list', async () => {
    // A brand created elsewhere (another tab, or just before reopening this form)
    // must show up immediately — this form must never reuse a previous mount's
    // cached /api/brands response.
    let brands = BRANDS
    mockFetchDefault((url) => {
      if (url.includes('/api/brands') && !url.includes('/parents')) return Promise.resolve({ ok: true, json: async () => ({ brands }) })
      return undefined
    })

    const { unmount } = render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    expect(screen.queryByRole('option', { name: 'Brand New Co' })).not.toBeInTheDocument()
    unmount()
    cleanup()

    brands = [...BRANDS, { id: 3, name: 'Brand New Co', title: 'Brand New Co', parent_id: null }]
    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    expect(screen.getByRole('option', { name: 'Brand New Co' })).toBeInTheDocument()
  })

  test('sub-brand dropdown includes brands nested more than one level under the chosen brand', async () => {
    // Some brand hierarchies run 3+ levels deep (e.g. IHG -> InterContinental ->
    // Crowne Plaza) — the Sub-brand list must surface every descendant, not just
    // direct children, or the deepest brands are never selectable.
    const nestedBrands = [
      ...BRANDS,
      { id: 100, name: 'IHG', title: 'IHG', parent_id: null },
      { id: 101, name: 'InterContinental', title: 'InterContinental', parent_id: 100 },
      { id: 102, name: 'Crowne Plaza', title: 'Crowne Plaza', parent_id: 101 },
    ]
    mockFetchDefault((url) => {
      if (url.includes('/api/brands') && !url.includes('/parents')) return Promise.resolve({ ok: true, json: async () => ({ brands: nestedBrands }) })
      return undefined
    })

    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()

    await userEvent.selectOptions(screen.getByTestId('booking-brand_id'), '100')

    expect(screen.getByRole('option', { name: /InterContinental/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Crowne Plaza/ })).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByTestId('booking-sub_brand_id'), '102')
    expect(screen.getByTestId('booking-sub_brand_id')).toHaveValue('102')
  })

  test('populates the Brand dropdown from GET /api/brands/parents', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/brands/parents')) {
        return Promise.resolve({ ok: true, json: async () => ({ data: [{ id: 50, name: 'Parents Only', title: 'Parents Only', parent_id: null }] }) })
      }
      return undefined
    })

    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()

    expect((global.fetch as jest.Mock).mock.calls.some(([u]) => String(u).includes('/api/brands/parents'))).toBe(true)
    const brandSelect = screen.getByTestId('booking-brand_id')
    expect(brandSelect).toHaveTextContent('Parents Only')
    expect(brandSelect).not.toHaveTextContent('Acme')
  })

  test('falls back to top-level brands from /api/brands when /api/brands/parents fails', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/brands/parents')) return Promise.resolve({ ok: false, json: async () => ({}) })
      return undefined
    })

    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()

    const brandSelect = screen.getByTestId('booking-brand_id')
    expect(brandSelect).toHaveTextContent('Acme')
    expect(brandSelect).not.toHaveTextContent('Acme Sub')
  })

  test('blocks advancing past Brand Details without a brand and property', async () => {
    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await clickNext()
    await clickNext()

    expect(await screen.findByTestId('booking-error')).toHaveTextContent('Please fill in required fields: Brand, Property.')
    expect(screen.getByText('Step 2 of 6 — Brand Details')).toBeInTheDocument()
  })

  test('selecting a brand loads its properties and advances once both are picked', async () => {
    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    await fillBrandAndProperty()
    await clickNext()

    expect(await screen.findByText('Step 3 of 6 — Booking Details')).toBeInTheDocument()
  })

  test('blocks advancing past Booking Details when contact fields are missing', async () => {
    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    await fillBrandAndProperty()
    await clickNext()
    await clickNext()

    expect(await screen.findByTestId('booking-error')).toHaveTextContent('Sales Contact Name')
    expect(screen.getByText('Step 3 of 6 — Booking Details')).toBeInTheDocument()
  })

  test('rejects an invalid sales phone format on Booking Details', async () => {
    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    await fillBrandAndProperty()
    await clickNext()
    await fillBookingDetailsStep()
    await userEvent.clear(screen.getByTestId('booking-sales_phone'))
    await userEvent.type(screen.getByTestId('booking-sales_phone'), '123')
    await clickNext()

    expect(await screen.findByTestId('booking-error')).toHaveTextContent('Sales Phone (invalid format)')
  })

  test('requires the associate split to total exactly 100% before leaving the Associates step', async () => {
    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    await goToStep('Associates')
    await userEvent.selectOptions(screen.getAllByTestId(/^booking-associate-.*-associate_id$/)[0], '5')
    await userEvent.type(screen.getAllByTestId(/^booking-associate-.*-associate_split$/)[0], '50')
    await clickNext()

    expect(await screen.findByTestId('booking-error')).toHaveTextContent('Associate split must total exactly 100% before proceeding.')
  })

  test('does not allow the same associate to be selected in more than one row', async () => {
    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    await goToStep('Associates')

    await userEvent.selectOptions(screen.getAllByTestId(/^booking-associate-.*-associate_id$/)[0], '5')
    await userEvent.click(screen.getByTestId('booking-add-associate'))

    const secondRowSelect = screen.getAllByTestId(/^booking-associate-.*-associate_id$/)[1]
    expect(screen.getAllByRole('option', { name: 'Assoc A' })).toHaveLength(1)
    expect(secondRowSelect).not.toHaveTextContent('Assoc A')
  })

  test('blocks advancing past Revenue when an added Booking Item row has no Book Item selected', async () => {
    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    await goToStep('Revenue')
    await userEvent.type(screen.getByTestId('booking-placement_fee'), '10')
    await fillFirstRevenueRow()
    await userEvent.click(screen.getByTestId('booking-add-item'))
    await clickNext()

    expect(await screen.findByTestId('booking-error')).toHaveTextContent(
      'Please select a Book Item for every booking item row, or remove the empty row.',
    )
    expect(screen.getByText('Step 4 of 6 — Revenue')).toBeInTheDocument()
  })

  test('treats Placement Fee as a percentage and blocks values over 100', async () => {
    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    await goToStep('Revenue')
    const fee = screen.getByTestId('booking-placement_fee')
    await userEvent.type(fee, '1500')
    expect(fee).toHaveValue('1500')
    expect(screen.getByText('Enter a percentage between 0 and 100 (e.g. 15 for 15%)')).toBeInTheDocument()

    await fillFirstRevenueRow()
    await clickNext()
    expect(await screen.findByTestId('booking-error')).toHaveTextContent(
      'Placement Fee: Enter a percentage between 0 and 100 (e.g. 15 for 15%).',
    )
    expect(screen.getByText('Step 4 of 6 — Revenue')).toBeInTheDocument()

    await userEvent.clear(fee)
    await userEvent.type(fee, '15.5')
    expect(screen.queryByText('Enter a percentage between 0 and 100 (e.g. 15 for 15%)')).not.toBeInTheDocument()
  })

  test('requires at least one uploaded document to create a booking', async () => {
    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillEntireForm({ withFile: false })
    await userEvent.click(screen.getByTestId('booking-submit'))

    expect(await screen.findByTestId('booking-error')).toHaveTextContent('Please upload at least one document before submitting.')
  })

  test('submits a full create request with the expected payload shape', async () => {
    const onSuccess = jest.fn()
    const createdEvent = { id: 99, title: 'New Program', status: 1 }
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/events') && options?.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({ event: createdEvent }) })
      }
      return undefined
    })

    render(<BookingForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await fillEntireForm()
    await userEvent.click(screen.getByTestId('booking-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(createdEvent))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.endsWith('/api/events') && o?.method === 'POST')
    expect(call).toBeDefined()
    // A file was attached, so the request must be multipart, not JSON.
    expect(call[1].body).toBeInstanceOf(FormData)
    const data = JSON.parse((call[1].body as FormData).get('data') as string)
    expect(data.brand_id).toBe(1)
    expect(data.property_id).toBe(10)
    expect(data.currency_id).toBe('1')
    expect(data.company_id).toBe('1')
    expect(data.booking_items).toEqual([{ book_item: '1', quantity: '2', contracted_rate: '', commissionable_rate: '' }])
    expect(data.associate_items).toEqual([{ associate_id: '5', associate_split: '100', gs_leadership: '1' }])
  })

  test('edit mode pre-fills fields from the booking prop and does not require a document', async () => {
    const onSuccess = jest.fn()
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/events/42') && options?.method === 'PUT') {
        return Promise.resolve({ ok: true, json: async () => ({ event: EDIT_BOOKING }) })
      }
      return undefined
    })
    render(<BookingForm booking={EDIT_BOOKING} onSuccess={onSuccess} onCancel={jest.fn()} />)

    expect(screen.getByTestId('booking-title')).toHaveValue('Existing Booking')
    await waitForRefDataLoaded()
    expect(screen.getByTestId('booking-brand_id')).toHaveValue('1')
    await goToStep('Booking Details')
    expect(screen.getByTestId('booking-currency_id')).toHaveValue('1')

    await goToStep('Documents')
    await userEvent.click(screen.getByTestId('booking-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalled())
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.endsWith('/api/events/42') && o?.method === 'PUT')
    expect(call).toBeDefined()
    expect(call[1].body).not.toBeInstanceOf(FormData)
    const body = JSON.parse(call[1].body)
    expect(body.title).toBe('Existing Booking')
  })

  test('a saved "No" for Mail Adv Invoice is not treated as missing on edit submit', async () => {
    // Regression test: the API can return advance_invoice as an actual boolean/0 rather
    // than the 'true'/'false' strings the select uses — a saved "No" must not be flagged
    // as a required field that still needs to be filled in.
    const onSuccess = jest.fn()
    const bookingWithNo = { ...EDIT_BOOKING, advance_invoice: false as unknown as string }
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/events/42') && options?.method === 'PUT') {
        return Promise.resolve({ ok: true, json: async () => ({ event: bookingWithNo }) })
      }
      return undefined
    })
    render(<BookingForm booking={bookingWithNo} onSuccess={onSuccess} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()

    await goToStep('Booking Details')
    expect(screen.getByTestId('booking-advance_invoice')).toHaveValue('false')

    await goToStep('Documents')
    await userEvent.click(screen.getByTestId('booking-submit'))

    expect(screen.queryByTestId('booking-error')).not.toBeInTheDocument()
    await waitFor(() => expect(onSuccess).toHaveBeenCalled())
    const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => u.endsWith('/api/events/42') && o?.method === 'PUT')
    const body = JSON.parse(call[1].body)
    expect(body.advance_invoice).toBe('false')
  })

  test('shows the server error message on a failed submit and preserves entered data', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/events/42') && options?.method === 'PUT') {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Booking dates overlap another event.' }) })
      }
      return undefined
    })
    render(<BookingForm booking={EDIT_BOOKING} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    await goToStep('Documents')
    await userEvent.click(screen.getByTestId('booking-submit'))

    expect(await screen.findByTestId('booking-error')).toHaveTextContent('Booking dates overlap another event.')
    await goToStep('Basic Info')
    expect(screen.getByTestId('booking-title')).toHaveValue('Existing Booking')
  })

  test('shows the booking creation date (not today) as the Booking Date when editing', async () => {
    mockFetchDefault()
    render(<BookingForm booking={{ ...EDIT_BOOKING, created_at: '2025-12-15T10:00:00.000000Z' }} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    await goToStep('Basic Info')

    const bookingDateInput = screen.getByText('Booking Date').parentElement!.querySelector('input')
    expect(bookingDateInput).toHaveValue('2025-12-15')
  })

  test('shows a network error message when the submit request throws', async () => {
    mockFetchDefault((url, options) => {
      if (url.endsWith('/api/events/42') && options?.method === 'PUT') {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<BookingForm booking={EDIT_BOOKING} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    await goToStep('Documents')
    await userEvent.click(screen.getByTestId('booking-submit'))

    expect(await screen.findByTestId('booking-error')).toHaveTextContent('Unable to reach the server. Please try again.')
  })

  test('caps uploaded files at MAX_FILES with a warning message', async () => {
    render(<BookingForm booking={EDIT_BOOKING} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    await goToStep('Documents')

    const files = Array.from({ length: 6 }, (_, i) => new File(['x'], `f${i}.pdf`, { type: 'application/pdf' }))
    await userEvent.upload(screen.getByTestId('booking-file-input'), files)

    expect(await screen.findByText('Maximum 5 files allowed. Only the first 5 were added.')).toBeInTheDocument()
    expect(screen.getByText('5 / 5 files')).toBeInTheDocument()
  })

  test('calls onCancel when Cancel is clicked', async () => {
    const onCancel = jest.fn()
    render(<BookingForm onSuccess={jest.fn()} onCancel={onCancel} />)
    await userEvent.click(screen.getByTestId('booking-cancel'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  test('Booking Item dropdown lists Single, Double, Suite first, then the rest alphabetically', async () => {
    const revenueTypes = [
      { id: 1, name: 'Sponsorship', title: 'Sponsorship' },
      { id: 2, name: 'Suite', title: 'Suite' },
      { id: 3, name: 'Airfare', title: 'Airfare' },
      { id: 4, name: 'Double', title: 'Double' },
      { id: 5, name: 'Meeting Room', title: 'Meeting Room' },
      { id: 6, name: 'single', title: ' single ' },
    ]
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types')) return Promise.resolve({ ok: true, json: async () => ({ revenue_types: revenueTypes }) })
      return undefined
    })
    render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitForRefDataLoaded()
    await goToStep('Revenue')

    const select = screen.getAllByTestId(/^booking-item-.*-book_item$/)[0] as HTMLSelectElement
    const labels = Array.from(select.options).filter(o => o.value !== '').map(o => o.textContent?.trim())
    expect(labels).toEqual(['single', 'Double', 'Suite', 'Airfare', 'Meeting Room', 'Sponsorship'])
  })

  // "Booking Title" (Basic Info step) and "Program Name" (Booking Details step) are the
  // same value — editing either one updates the other, and both are submitted equal.
  describe('Booking Title ↔ Program Name sync', () => {
    function mockCreate() {
      mockFetchDefault((url, options) => {
        if (url.endsWith('/api/events') && options?.method === 'POST') {
          return Promise.resolve({ ok: true, json: async () => ({ event: { id: 1 } }) })
        }
        return undefined
      })
    }

    async function submittedData() {
      await goToStep('Documents')
      await userEvent.click(screen.getByTestId('booking-submit'))
      let call: [string, RequestInit] | undefined
      await waitFor(() => {
        call = (global.fetch as jest.Mock).mock.calls.find(([u, o]) => /\/api\/events(\/\d+)?$/.test(u) && (o?.method === 'POST' || o?.method === 'PUT'))
        expect(call).toBeDefined()
      })
      return JSON.parse((call![1].body as FormData).get('data') as string)
    }

    test('typing a Booking Title fills Program Name', async () => {
      render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
      await userEvent.type(screen.getByTestId('booking-title'), 'Annual Summit')
      await goToStep('Booking Details')
      expect(screen.getByTestId('booking-program_name')).toHaveValue('Annual Summit')
    })

    test('editing Program Name updates Booking Title', async () => {
      render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
      await userEvent.type(screen.getByTestId('booking-title'), 'Annual Summit')
      await goToStep('Booking Details')
      await userEvent.type(screen.getByTestId('booking-program_name'), ' 2026')
      await goToStep('Basic Info')
      expect(screen.getByTestId('booking-title')).toHaveValue('Annual Summit 2026')
    })

    test('add booking submits identical title and program_name', async () => {
      mockCreate()
      render(<BookingForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
      await fillEntireForm()
      await goToStep('Booking Details')
      await userEvent.type(screen.getByTestId('booking-program_name'), ' Edited')

      const data = await submittedData()
      expect(data.title).toBe('New Program Edited')
      expect(data.program_name).toBe('New Program Edited')
    })

    test('edit booking pre-fills both fields from the saved title', async () => {
      render(<BookingForm booking={{ ...EDIT_BOOKING, program_name: 'Stale Program' }} onSuccess={jest.fn()} onCancel={jest.fn()} />)
      expect(screen.getByTestId('booking-title')).toHaveValue('Existing Booking')
      await goToStep('Booking Details')
      expect(screen.getByTestId('booking-program_name')).toHaveValue('Existing Booking')
    })

    test('edit booking falls back to program_name when the saved title is empty', async () => {
      render(<BookingForm booking={{ ...EDIT_BOOKING, title: '', program_name: 'Only Program' }} onSuccess={jest.fn()} onCancel={jest.fn()} />)
      expect(screen.getByTestId('booking-title')).toHaveValue('Only Program')
    })
  })
})
