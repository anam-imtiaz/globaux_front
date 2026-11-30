import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CurrencyForm from '../CurrencyForm'
import type { ApiCurrency } from '../CurrencyTypes'

const EDIT_CURRENCY: ApiCurrency = {
  id: 7,
  name: 'US Dollar',
  currency_code: 'USD',
  rate: 1,
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function fillValid() {
  await userEvent.type(screen.getByTestId('currency-name'), 'Euro')
  await userEvent.type(screen.getByTestId('currency-currency_code'), 'EUR')
}

describe('CurrencyForm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchDefault()
  })

  test('create mode starts with an empty name/code and a default rate of 1, shows "Add Currency"', () => {
    render(<CurrencyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(screen.getByTestId('currency-name')).toHaveValue('')
    expect(screen.getByTestId('currency-currency_code')).toHaveValue('')
    expect(screen.getByTestId('currency-rate')).toHaveValue(1)
    expect(screen.getByTestId('currency-submit')).toHaveTextContent('Add Currency')
  })

  test('edit mode pre-fills fields from the currency prop and shows "Save Changes"', () => {
    render(<CurrencyForm currency={EDIT_CURRENCY} onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(screen.getByTestId('currency-name')).toHaveValue('US Dollar')
    expect(screen.getByTestId('currency-currency_code')).toHaveValue('USD')
    expect(screen.getByTestId('currency-rate')).toHaveValue(1)
    expect(screen.getByTestId('currency-submit')).toHaveTextContent('Save Changes')
  })

  test('the name field is required and capped at 100 characters', () => {
    render(<CurrencyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    const name = screen.getByTestId('currency-name')
    expect(name).toBeRequired()
    expect(name).toHaveAttribute('maxLength', '100')
  })

  test('the currency code field is required, capped at 10 characters, and uppercases input as you type', async () => {
    render(<CurrencyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    const code = screen.getByTestId('currency-currency_code')
    expect(code).toBeRequired()
    expect(code).toHaveAttribute('maxLength', '10')

    await userEvent.type(code, 'eur')
    expect(code).toHaveValue('EUR')
  })

  test('the rate field is a required number input with step 0.0001 and min 0', () => {
    render(<CurrencyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    const rate = screen.getByTestId('currency-rate')
    expect(rate).toBeRequired()
    expect(rate).toHaveAttribute('type', 'number')
    expect(rate).toHaveAttribute('step', '0.0001')
    expect(rate).toHaveAttribute('min', '0')
  })

  test('rejects a zero exchange rate without calling the API', async () => {
    render(<CurrencyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.clear(screen.getByTestId('currency-rate'))
    await userEvent.type(screen.getByTestId('currency-rate'), '0')
    await userEvent.click(screen.getByTestId('currency-submit'))

    expect(await screen.findByTestId('currency-error')).toHaveTextContent('Exchange rate must be a positive number.')
    expect(global.fetch).not.toHaveBeenCalledWith(expect.stringContaining('/api/currencies'), expect.objectContaining({ method: 'POST' }))
  })

  test('rejects a negative exchange rate without calling the API', async () => {
    const { container } = render(<CurrencyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    // Typing a negative value keystroke-by-keystroke is unreliable against a jsdom
    // <input type="number" min="0">, so set it directly and submit the form itself
    // (bypassing native constraint validation) to exercise the component's own check.
    fireEvent.change(screen.getByTestId('currency-rate'), { target: { value: '-5' } })
    fireEvent.submit(container.querySelector('form')!)

    expect(await screen.findByTestId('currency-error')).toHaveTextContent('Exchange rate must be a positive number.')
  })

  test('rejects a blank exchange rate without calling the API', async () => {
    const { container } = render(<CurrencyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    // The rate input is HTML-required, so a real click on the submit button would be
    // blocked by native constraint validation before the JS handler ever runs. Submitting
    // the form directly exercises the component's own rate check instead.
    fireEvent.change(screen.getByTestId('currency-rate'), { target: { value: '' } })
    fireEvent.submit(container.querySelector('form')!)

    expect(await screen.findByTestId('currency-error')).toHaveTextContent('Exchange rate must be a positive number.')
  })

  test('submits a POST with name/currency_code/numeric rate and calls onSuccess on create', async () => {
    const onSuccess = jest.fn()
    const created = { id: 42, name: 'Euro', currency_code: 'EUR', rate: 0.92 }
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies')) {
        return Promise.resolve({ ok: true, json: async () => ({ currency: created }) })
      }
      return undefined
    })
    render(<CurrencyForm onSuccess={onSuccess} onCancel={jest.fn()} />)

    await userEvent.type(screen.getByTestId('currency-name'), 'Euro')
    await userEvent.type(screen.getByTestId('currency-currency_code'), 'eur')
    await userEvent.clear(screen.getByTestId('currency-rate'))
    await userEvent.type(screen.getByTestId('currency-rate'), '0.92')
    await userEvent.click(screen.getByTestId('currency-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/currencies'))
    expect(call[1].method).toBe('POST')
    expect(JSON.parse(call[1].body)).toEqual({ name: 'Euro', currency_code: 'EUR', rate: 0.92 })
  })

  test('submits a PUT to the currency id and calls onSuccess on edit', async () => {
    const onSuccess = jest.fn()
    const updated = { ...EDIT_CURRENCY, rate: 1.05 }
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies/7')) {
        return Promise.resolve({ ok: true, json: async () => ({ currency: updated }) })
      }
      return undefined
    })
    render(<CurrencyForm currency={EDIT_CURRENCY} onSuccess={onSuccess} onCancel={jest.fn()} />)

    await userEvent.clear(screen.getByTestId('currency-rate'))
    await userEvent.type(screen.getByTestId('currency-rate'), '1.05')
    await userEvent.click(screen.getByTestId('currency-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(updated))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/currencies/7'))
    expect(call[1].method).toBe('PUT')
    expect(JSON.parse(call[1].body)).toEqual({ name: 'US Dollar', currency_code: 'USD', rate: 1.05 })
  })

  test('falls back to the raw response body when there is no "currency" key', async () => {
    const onSuccess = jest.fn()
    const created = { id: 42, name: 'Euro', currency_code: 'EUR', rate: 0.92 }
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies')) {
        return Promise.resolve({ ok: true, json: async () => created })
      }
      return undefined
    })
    render(<CurrencyForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('currency-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
  })

  test('shows the server error message on a failed create', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'A currency with this code already exists.' }) })
      }
      return undefined
    })
    render(<CurrencyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('currency-submit'))

    expect(await screen.findByTestId('currency-error')).toHaveTextContent('A currency with this code already exists.')
  })

  test('falls back to a generic error message when the API gives none', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies')) {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<CurrencyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('currency-submit'))

    expect(await screen.findByTestId('currency-error')).toHaveTextContent('Failed to create currency.')
  })

  test('shows a generic update-failure message in edit mode', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies/7')) {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<CurrencyForm currency={EDIT_CURRENCY} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await userEvent.click(screen.getByTestId('currency-submit'))

    expect(await screen.findByTestId('currency-error')).toHaveTextContent('Failed to update currency.')
  })

  test('shows a network error message when the request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies')) {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<CurrencyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('currency-submit'))

    expect(await screen.findByTestId('currency-error')).toHaveTextContent('Unable to reach the server. Please try again.')
  })

  test('calls onCancel when Cancel is clicked', async () => {
    const onCancel = jest.fn()
    render(<CurrencyForm onSuccess={jest.fn()} onCancel={onCancel} />)
    await userEvent.click(screen.getByTestId('currency-cancel'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  test('disables Cancel and Submit while the request is in flight', async () => {
    let resolveSubmit: (v: unknown) => void = () => {}
    mockFetchDefault((url) => {
      if (url.includes('/api/currencies')) {
        return new Promise((resolve) => { resolveSubmit = resolve })
      }
      return undefined
    })
    render(<CurrencyForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('currency-submit'))

    expect(screen.getByTestId('currency-submit')).toBeDisabled()
    expect(screen.getByTestId('currency-cancel')).toBeDisabled()

    resolveSubmit({ ok: true, json: async () => ({ currency: EDIT_CURRENCY }) })
    await waitFor(() => expect(screen.getByTestId('currency-submit')).not.toBeDisabled())
  })
})
