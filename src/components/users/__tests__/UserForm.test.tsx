import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import UserForm from '../UserForm'
import type { ApiUser } from '../UserModal'
import { useAuth } from '@/context/AuthContext'

jest.mock('@/context/AuthContext', () => {
  const actual = jest.requireActual('@/context/AuthContext')
  return { ...actual, useAuth: jest.fn() }
})

const ROLES = [
  { id: 1, name: 'Associate', slug: 'associate' },
  { id: 2, name: 'Manager', slug: 'manager' },
  { id: 3, name: 'Admin', slug: 'admin' },
]

const EDIT_USER: ApiUser = {
  id: 7,
  first_name: 'Jane',
  last_name: 'Doe',
  username: 'jdoe',
  email: 'jane@example.com',
  role_id: 1,
  status: 'active',
}

const VALID_PW = 'Str0ng!Pass'

function mockAuthValue(overrides: Partial<ReturnType<typeof useAuth>> = {}) {
  ;(useAuth as jest.Mock).mockReturnValue({
    user: { id: 99 },
    isSuperAdmin: false,
    ...overrides,
  })
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/roles')) {
      return Promise.resolve({ ok: true, json: async () => ({ roles: ROLES }) })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function fillRequiredFields() {
  await userEvent.type(screen.getByTestId('user-first_name'), 'Jane')
  await userEvent.type(screen.getByTestId('user-last_name'), 'Doe')
  await userEvent.type(screen.getByTestId('user-username'), 'jdoe')
  await userEvent.type(screen.getByTestId('user-email'), 'jane@example.com')
}

describe('UserForm', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAuthValue()
    mockFetchDefault()
  })

  test('create mode requires a password and shows "Add User" as the submit label', async () => {
    const { container } = render(<UserForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillRequiredFields()
    // The password input is HTML-required, so a real click on the submit button would be
    // blocked by native constraint validation before the JS handler ever runs. Submitting
    // the form directly exercises the component's own validatePasswords() fallback.
    fireEvent.submit(container.querySelector('form')!)

    expect(await screen.findByTestId('user-password-error')).toHaveTextContent('Password is required.')
    expect(screen.getByTestId('user-submit')).toHaveTextContent('Add User')
    expect(global.fetch).not.toHaveBeenCalledWith(expect.stringContaining('/api/users'), expect.objectContaining({ method: 'POST' }))
  })

  test('edit mode pre-fills fields from the user prop and shows "Save Changes"', async () => {
    render(<UserForm user={EDIT_USER} onSuccess={jest.fn()} onCancel={jest.fn()} />)

    expect(screen.getByTestId('user-first_name')).toHaveValue('Jane')
    expect(screen.getByTestId('user-last_name')).toHaveValue('Doe')
    expect(screen.getByTestId('user-username')).toHaveValue('jdoe')
    expect(screen.getByTestId('user-email')).toHaveValue('jane@example.com')
    expect(screen.getByTestId('user-submit')).toHaveTextContent('Save Changes')
  })

  test('edit mode allows submitting with no password at all', async () => {
    const onSuccess = jest.fn()
    mockFetchDefault((url) => {
      if (url.includes('/api/users/7')) {
        return Promise.resolve({ ok: true, json: async () => ({ user: { ...EDIT_USER } }) })
      }
      return undefined
    })
    render(<UserForm user={EDIT_USER} onSuccess={onSuccess} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('user-role')).not.toBeDisabled())

    await userEvent.click(screen.getByTestId('user-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalled())
    const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/users/7'))
    expect(call[1].method).toBe('PUT')
    const body = JSON.parse(call[1].body)
    expect(body.password).toBeUndefined()
  })

  test('shows an inline error for an invalid email after blur', async () => {
    render(<UserForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    const emailInput = screen.getByTestId('user-email')
    await userEvent.type(emailInput, 'not-an-email')
    await userEvent.tab()

    expect(await screen.findByTestId('user-email-error')).toHaveTextContent('Enter a valid email address')
  })

  test('rejects an invalid email on submit without calling the create endpoint', async () => {
    const { container } = render(<UserForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await userEvent.type(screen.getByTestId('user-first_name'), 'Jane')
    await userEvent.type(screen.getByTestId('user-last_name'), 'Doe')
    await userEvent.type(screen.getByTestId('user-username'), 'jdoe')
    await userEvent.type(screen.getByTestId('user-email'), 'not-an-email')
    await userEvent.type(screen.getByTestId('user-password'), VALID_PW)
    await userEvent.type(screen.getByTestId('user-confirm_password'), VALID_PW)
    // type="email" makes this HTML-invalid, so bypass native constraint validation the
    // same way as the password-required test above to reach the component's own check.
    fireEvent.submit(container.querySelector('form')!)

    expect(await screen.findByTestId('user-error')).toHaveTextContent('Please enter a valid Email address.')
    expect(global.fetch).not.toHaveBeenCalledWith(expect.stringContaining('/api/users'), expect.objectContaining({ method: 'POST' }))
  })

  test.each([
    ['too short', 'Ab1!'],
    ['no uppercase', 'lowercase1!'],
    ['no lowercase', 'UPPERCASE1!'],
    ['no number', 'NoNumber!!'],
    ['no special character', 'NoSpecial1'],
  ])('rejects a create-mode password that is %s', async (_label, badPassword) => {
    render(<UserForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillRequiredFields()
    await userEvent.type(screen.getByTestId('user-password'), badPassword)
    await userEvent.type(screen.getByTestId('user-confirm_password'), badPassword)
    await userEvent.click(screen.getByTestId('user-submit'))

    expect(await screen.findByTestId('user-password-error')).toHaveTextContent('Password does not meet the requirements.')
  })

  test('rejects mismatched password/confirm-password on submit', async () => {
    render(<UserForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillRequiredFields()
    await userEvent.type(screen.getByTestId('user-password'), VALID_PW)
    await userEvent.type(screen.getByTestId('user-confirm_password'), 'Different1!')
    await userEvent.click(screen.getByTestId('user-submit'))

    expect(await screen.findByTestId('user-password-error')).toHaveTextContent('Passwords do not match.')
  })

  test('renders a live strength checklist while typing the password', async () => {
    render(<UserForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await userEvent.type(screen.getByTestId('user-password'), 'weak')

    expect(screen.getByText('At least 8 characters')).toBeInTheDocument()
    expect(screen.getByText('One uppercase letter')).toBeInTheDocument()
    expect(screen.getByText('One number')).toBeInTheDocument()
    expect(screen.getByText('One special character')).toBeInTheDocument()
  })

  test('submits the create payload with role_id and password on success', async () => {
    const onSuccess = jest.fn()
    const created = { ...EDIT_USER, id: 42 }
    mockFetchDefault((url) => {
      if (url.includes('/api/users') && !url.includes('/api/roles')) {
        return Promise.resolve({ ok: true, json: async () => ({ user: created }) })
      }
      return undefined
    })
    render(<UserForm onSuccess={onSuccess} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('user-role')).not.toBeDisabled())

    await fillRequiredFields()
    await userEvent.type(screen.getByTestId('user-password'), VALID_PW)
    await userEvent.type(screen.getByTestId('user-confirm_password'), VALID_PW)
    await userEvent.selectOptions(screen.getByTestId('user-role'), '2')
    await userEvent.click(screen.getByTestId('user-submit'))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
    const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/users') && !u.includes('/api/roles'))
    expect(call[1].method).toBe('POST')
    expect(JSON.parse(call[1].body)).toEqual({
      first_name: 'Jane',
      last_name: 'Doe',
      username: 'jdoe',
      email: 'jane@example.com',
      status: 'active',
      role_id: 2,
      password: VALID_PW,
    })
  })

  test('shows the server error message and clears passwords on a failed submit', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/users') && !url.includes('/api/roles')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Username already taken.' }) })
      }
      return undefined
    })
    render(<UserForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillRequiredFields()
    await userEvent.type(screen.getByTestId('user-password'), VALID_PW)
    await userEvent.type(screen.getByTestId('user-confirm_password'), VALID_PW)
    await userEvent.click(screen.getByTestId('user-submit'))

    expect(await screen.findByTestId('user-error')).toHaveTextContent('Username already taken.')
    expect(screen.getByTestId('user-password')).toHaveValue('')
    expect(screen.getByTestId('user-confirm_password')).toHaveValue('')
  })

  test('falls back to a generic error message when the API gives none', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/users') && !url.includes('/api/roles')) {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })
    render(<UserForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillRequiredFields()
    await userEvent.type(screen.getByTestId('user-password'), VALID_PW)
    await userEvent.type(screen.getByTestId('user-confirm_password'), VALID_PW)
    await userEvent.click(screen.getByTestId('user-submit'))

    expect(await screen.findByTestId('user-error')).toHaveTextContent('Failed to create user.')
  })

  test('shows a network error message when the request throws', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/users') && !url.includes('/api/roles')) {
        return Promise.reject(new Error('network down'))
      }
      return undefined
    })
    render(<UserForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillRequiredFields()
    await userEvent.type(screen.getByTestId('user-password'), VALID_PW)
    await userEvent.type(screen.getByTestId('user-confirm_password'), VALID_PW)
    await userEvent.click(screen.getByTestId('user-submit'))

    expect(await screen.findByTestId('user-error')).toHaveTextContent('Unable to reach the server. Please try again.')
  })

  test('hides admin-tier roles from a non-super-admin', async () => {
    render(<UserForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('user-role')).not.toBeDisabled())

    expect(screen.queryByRole('option', { name: 'Admin' })).not.toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Associate' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Manager' })).toBeInTheDocument()
  })

  test('shows admin-tier roles to a super-admin', async () => {
    mockAuthValue({ isSuperAdmin: true })
    render(<UserForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await waitFor(() => expect(screen.getByTestId('user-role')).not.toBeDisabled())

    expect(screen.getByRole('option', { name: 'Admin' })).toBeInTheDocument()
  })

  test('locks the role field when a non-super-admin edits their own account', async () => {
    mockAuthValue({ user: { id: EDIT_USER.id }, isSuperAdmin: false })
    render(<UserForm user={EDIT_USER} onSuccess={jest.fn()} onCancel={jest.fn()} />)

    await waitFor(() => expect(screen.getByTestId('user-role')).toBeDisabled())
    expect(screen.getByText('You cannot change your own role.')).toBeInTheDocument()
  })

  test('does not lock the role field when a super-admin edits their own account', async () => {
    mockAuthValue({ user: { id: EDIT_USER.id }, isSuperAdmin: true })
    render(<UserForm user={EDIT_USER} onSuccess={jest.fn()} onCancel={jest.fn()} />)

    await waitFor(() => expect(screen.getByTestId('user-role')).not.toBeDisabled())
    expect(screen.queryByText('You cannot change your own role.')).not.toBeInTheDocument()
  })

  test('calls onCancel when Cancel is clicked', async () => {
    const onCancel = jest.fn()
    render(<UserForm onSuccess={jest.fn()} onCancel={onCancel} />)
    await userEvent.click(screen.getByTestId('user-cancel'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  test('disables the submit button while the request is in flight', async () => {
    let resolveSubmit: (v: unknown) => void = () => {}
    mockFetchDefault((url) => {
      if (url.includes('/api/users') && !url.includes('/api/roles')) {
        return new Promise((resolve) => { resolveSubmit = resolve })
      }
      return undefined
    })
    render(<UserForm onSuccess={jest.fn()} onCancel={jest.fn()} />)
    await fillRequiredFields()
    await userEvent.type(screen.getByTestId('user-password'), VALID_PW)
    await userEvent.type(screen.getByTestId('user-confirm_password'), VALID_PW)
    await userEvent.click(screen.getByTestId('user-submit'))

    expect(screen.getByTestId('user-submit')).toBeDisabled()
    resolveSubmit({ ok: true, json: async () => ({ user: EDIT_USER }) })
    await waitFor(() => expect(screen.getByTestId('user-submit')).not.toBeDisabled())
  })
})
