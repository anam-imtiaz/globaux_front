import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ExpenseTypeForm from '../ExpenseTypeForm'
import type { ApiExpenseType } from '../ExpenseTypeTypes'

const EDIT_EXPENSE_TYPE: ApiExpenseType = {
  id: 7,
  title: 'Service Expense',
  status: true,
  is_night: true,
  is_meeting: false,
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function fillValid() {
  await userEvent.type(screen.getByTestId('expense-type-title'), 'Travel Expense')
}

describe('ExpenseTypeForm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchDefault()
  })

  test('create mode starts blank with Night/Meeting off and Status Active, shows "Add Expense Type"', () => {
    render(<ExpenseTypeForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(screen.getByTestId('expense-type-title')).toHaveValue('')
    expect(screen.getByTestId('expense-type-night-no')).toHaveClass('bg-slate-500')
    expect(screen.getByTestId('expense-type-meeting-no')).toHaveClass('bg-slate-500')
    expect(screen.getByTestId('expense-type-status-active')).toHaveClass('bg-emerald-600')
    expect(screen.getByTestId('expense-type-submit')).toHaveTextContent('Add Expense Type')
  })

  test('edit mode pre-fills fields from the expenseType prop and shows "Save Changes"', () => {
    render(<ExpenseTypeForm expenseType={EDIT_EXPENSE_TYPE} onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(screen.getByTestId('expense-type-title')).toHaveValue('Service Expense')
    expect(screen.getByTestId('expense-type-night-yes')).toHaveClass('bg-emerald-600')
    expect(screen.getByTestId('expense-type-meeting-no')).toHaveClass('bg-slate-500')
    expect(screen.getByTestId('expense-type-status-active')).toHaveClass('bg-emerald-600')
    expect(screen.getByTestId('expense-type-submit')).toHaveTextContent('Save Changes')
  })

  test('the title field is required and capped at 100 characters', () => {
    render(<ExpenseTypeForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    const title = screen.getByTestId('expense-type-title')
    expect(title).toBeRequired()
    expect(title).toHaveAttribute('maxLength', '100')
  })

  test('toggles Is Night, Is Meeting, and Status independently', async () => {
    render(<ExpenseTypeForm onSuccess={jest.fn()} onCancel={jest.fn()} />)

    await userEvent.click(screen.getByTestId('expense-type-night-yes'))
    await userEvent.click(screen.getByTestId('expense-type-meeting-yes'))
    await userEvent.click(screen.getByTestId('expense-type-status-inactive'))

    expect(screen.getByTestId('expense-type-night-yes')).toHaveClass('bg-emerald-600')
    expect(screen.getByTestId('expense-type-meeting-yes')).toHaveClass('bg-emerald-600')
    expect(screen.getByTestId('expense-type-status-inactive')).toHaveClass('bg-slate-500')
    expect(screen.getByTestId('expense-type-status-active')).not.toHaveClass('bg-emerald-600')
  })

  test('submits a POST to /api/revenue-types with title/status/night/meeting and calls onSuccess on create', async () => {
    const onSuccess = jest.fn()
    const created = { id: 42, title: 'Travel Expense', status: true, is_night: false, is_meeting: true }
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types')) {
        return Promise.resolve({ ok: true, json: async () => ({ revenue_type: created }) })
      }
      return undefined
    })
    render(<ExpenseTypeForm onSuccess={onSuccess} onCancel={jest.fn()} />)

    await fillValid()
    await userEvent.click(screen.getByTestId('expense-type-meeting-yes'))
    await userEvent.click(screen.getByTestId('expense-type-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/revenue-types'))
    expect(call[0]).toContain('/api/revenue-types')
    expect(call[1].method).toBe('POST')
    // NOTE: the outgoing body uses `night`/`meeting` — not `is_night`/`is_meeting`, which is
    // what ApiExpenseType and the table/list actually read. This pins the form's current
    // (likely mismatched) wire format rather than the field names used elsewhere in the module.
    expect(JSON.parse(call[1].body)).toEqual({ title: 'Travel Expense', status: true, night: false, meeting: true })
  })

  test('submits a PUT to /api/revenue-types/:id and calls onSuccess on edit', async () => {
    const onSuccess = jest.fn()
    const updated = { ...EDIT_EXPENSE_TYPE, title: 'Service Expense Renamed' }
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types/7')) {
        return Promise.resolve({ ok: true, json: async () => ({ revenue_type: updated }) })
      }
      return undefined
    })
    render(<ExpenseTypeForm expenseType={EDIT_EXPENSE_TYPE} onSuccess={onSuccess} onCancel={jest.fn()} />)

    await userEvent.clear(screen.getByTestId('expense-type-title'))
    await userEvent.type(screen.getByTestId('expense-type-title'), 'Service Expense Renamed')
    await userEvent.click(screen.getByTestId('expense-type-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(updated))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/revenue-types/7'))
    expect(call[1].method).toBe('PUT')
    expect(JSON.parse(call[1].body)).toEqual({ title: 'Service Expense Renamed', status: true, night: true, meeting: false })
  })

  test('falls back to camelCase revenueType, then the raw body, when there is no revenue_type key', async () => {
    const onSuccess = jest.fn()
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types')) {
        return Promise.resolve({ ok: true, json: async () => ({ revenueType: { id: 1, title: 'X' } }) })
      }
      return undefined
    })
    render(<ExpenseTypeForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('expense-type-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({ id: 1, title: 'X' }))
  })

  test('falls back to the raw response body when there is neither revenue_type nor revenueType', async () => {
    const onSuccess = jest.fn()
    const raw = { id: 1, title: 'X' }
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types')) {
        return Promise.resolve({ ok: true, json: async () => raw })
      }
      return undefined
    })
    render(<ExpenseTypeForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('expense-type-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(raw))
  })

  test('shows the server error message on a failed create', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'A duplicate expense type already exists.' }) })
      }
      return undefined
    })
    render(<ExpenseTypeForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('expense-type-submit'))

    expect(await screen.findByTestId('expense-type-error')).toHaveTextContent('A duplicate expense type already exists.')
  })

  test('falls back to a generic error message when the API gives none', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types')) {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<ExpenseTypeForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('expense-type-submit'))

    expect(await screen.findByTestId('expense-type-error')).toHaveTextContent('Failed to create expense type.')
  })

  test('shows a generic update-failure message in edit mode', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types/7')) {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<ExpenseTypeForm expenseType={EDIT_EXPENSE_TYPE} onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await userEvent.click(screen.getByTestId('expense-type-submit'))

    expect(await screen.findByTestId('expense-type-error')).toHaveTextContent('Failed to update expense type.')
  })

  test('shows a network error message when the request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types')) {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<ExpenseTypeForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('expense-type-submit'))

    expect(await screen.findByTestId('expense-type-error')).toHaveTextContent('Unable to reach the server. Please try again.')
  })

  test('calls onCancel when Cancel is clicked', async () => {
    const onCancel = jest.fn()
    render(<ExpenseTypeForm onSuccess={jest.fn()} onCancel={onCancel} />)
    await userEvent.click(screen.getByTestId('expense-type-cancel'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  test('disables Cancel and Submit while the request is in flight', async () => {
    let resolveSubmit: (v: unknown) => void = () => {}
    mockFetchDefault((url) => {
      if (url.includes('/api/revenue-types')) {
        return new Promise((resolve) => { resolveSubmit = resolve })
      }
      return undefined
    })
    render(<ExpenseTypeForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillValid()
    await userEvent.click(screen.getByTestId('expense-type-submit'))

    expect(screen.getByTestId('expense-type-submit')).toBeDisabled()
    expect(screen.getByTestId('expense-type-cancel')).toBeDisabled()

    resolveSubmit({ ok: true, json: async () => ({ revenue_type: EDIT_EXPENSE_TYPE }) })
    await waitFor(() => expect(screen.getByTestId('expense-type-submit')).not.toBeDisabled())
  })
})
