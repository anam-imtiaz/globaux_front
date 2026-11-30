import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ProfilePage from '../page'

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { name: 'Ada Lovelace', email: 'ada@example.com', roles: [] },
    token: 'auth-token',
    updateUser: jest.fn(),
    isSuperAdmin: false,
    isAdmin: false,
  }),
}))

const VALID_NEW_PW = 'NewPass1!'

function mockFetchDefault(overrides?: (url: string, options: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (url.includes('/api/auth/me')) {
      return Promise.resolve({
        ok: true,
        json: async () => ({ user: { first_name: 'Ada', last_name: 'Lovelace', username: 'ada', email: 'ada@example.com' } }),
      })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function goToSecurityTab() {
  await userEvent.click(screen.getByTestId('settings-tab-security'))
}

async function fillPasswords(current: string, next: string, confirm: string) {
  if (current) await userEvent.type(screen.getByTestId('security-current-password'), current)
  if (next) await userEvent.type(screen.getByTestId('security-new-password'), next)
  if (confirm) await userEvent.type(screen.getByTestId('security-confirm-password'), confirm)
}

describe('ProfilePage — Security tab (change password while logged in)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchDefault()
  })

  test('requires the current password', async () => {
    render(<ProfilePage />)
    await goToSecurityTab()
    await fillPasswords('', VALID_NEW_PW, VALID_NEW_PW)
    await userEvent.click(screen.getByTestId('security-save'))

    expect(await screen.findByTestId('security-error')).toHaveTextContent('Enter your current password.')
  })

  test.each([
    ['short', 'Ab1!'],
    ['no uppercase', 'lowercase1!'],
    ['no number', 'NoNumber!'],
    ['no special character', 'NoSpecial1'],
  ])('rejects a new password that is %s', async (_label, badPassword) => {
    render(<ProfilePage />)
    await goToSecurityTab()
    await fillPasswords('CurrentPass1!', badPassword, badPassword)
    await userEvent.click(screen.getByTestId('security-save'))

    expect(await screen.findByTestId('security-error')).toHaveTextContent('New password does not meet the requirements.')
  })

  test('shows a live "Passwords match" / mismatch indicator as confirm is typed', async () => {
    render(<ProfilePage />)
    await goToSecurityTab()
    await userEvent.type(screen.getByTestId('security-new-password'), VALID_NEW_PW)
    await userEvent.type(screen.getByTestId('security-confirm-password'), 'Different1!')

    expect(await screen.findByText("Passwords don't match")).toBeInTheDocument()

    await userEvent.clear(screen.getByTestId('security-confirm-password'))
    await userEvent.type(screen.getByTestId('security-confirm-password'), VALID_NEW_PW)

    expect(await screen.findByText('Passwords match')).toBeInTheDocument()
  })

  test('rejects mismatched new/confirm passwords on submit', async () => {
    render(<ProfilePage />)
    await goToSecurityTab()
    await fillPasswords('CurrentPass1!', VALID_NEW_PW, 'Different1!')
    await userEvent.click(screen.getByTestId('security-save'))

    expect(await screen.findByTestId('security-error')).toHaveTextContent('Passwords do not match.')
  })

  test('submits current/new password with Bearer auth to change-password endpoint', async () => {
    render(<ProfilePage />)
    await goToSecurityTab()
    await fillPasswords('CurrentPass1!', VALID_NEW_PW, VALID_NEW_PW)
    await userEvent.click(screen.getByTestId('security-save'))

    await waitFor(() => {
      const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/auth/change-password'))
      expect(call).toBeDefined()
    })
    const [, options] = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/auth/change-password'))
    expect(options.headers.Authorization).toBe('Bearer auth-token')
    expect(JSON.parse(options.body)).toEqual({
      current_password: 'CurrentPass1!',
      password: VALID_NEW_PW,
      password_confirmation: VALID_NEW_PW,
    })
  })

  test('clears the fields and shows "Updated!" briefly on success', async () => {
    render(<ProfilePage />)
    await goToSecurityTab()
    await fillPasswords('CurrentPass1!', VALID_NEW_PW, VALID_NEW_PW)
    await userEvent.click(screen.getByTestId('security-save'))

    await waitFor(() => expect(screen.getByTestId('security-save')).toHaveTextContent('Updated!'))
    expect(screen.getByTestId('security-current-password')).toHaveValue('')
    expect(screen.getByTestId('security-new-password')).toHaveValue('')
    expect(screen.getByTestId('security-confirm-password')).toHaveValue('')
  })

  test('shows the server error message when the current password is wrong', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/auth/change-password')) {
        return Promise.resolve({ ok: false, json: async () => ({ message: 'Current password is incorrect.' }) })
      }
      return undefined
    })

    render(<ProfilePage />)
    await goToSecurityTab()
    await fillPasswords('WrongCurrent1!', VALID_NEW_PW, VALID_NEW_PW)
    await userEvent.click(screen.getByTestId('security-save'))

    expect(await screen.findByTestId('security-error')).toHaveTextContent('Current password is incorrect.')
    expect(screen.getByTestId('security-current-password')).toHaveValue('WrongCurrent1!')
  })

  test('falls back to a generic error message when the API gives none', async () => {
    mockFetchDefault((url) => {
      if (url.includes('/api/auth/change-password')) {
        return Promise.resolve({ ok: false, json: async () => ({}) })
      }
      return undefined
    })

    render(<ProfilePage />)
    await goToSecurityTab()
    await fillPasswords('CurrentPass1!', VALID_NEW_PW, VALID_NEW_PW)
    await userEvent.click(screen.getByTestId('security-save'))

    expect(await screen.findByTestId('security-error')).toHaveTextContent('Failed to update password.')
  })

  test('disables the save button while the request is in flight', async () => {
    let resolveSave: (v: unknown) => void = () => {}
    mockFetchDefault((url) => {
      if (url.includes('/api/auth/change-password')) {
        return new Promise((resolve) => { resolveSave = resolve })
      }
      return undefined
    })

    render(<ProfilePage />)
    await goToSecurityTab()
    await fillPasswords('CurrentPass1!', VALID_NEW_PW, VALID_NEW_PW)
    await userEvent.click(screen.getByTestId('security-save'))

    expect(screen.getByTestId('security-save')).toBeDisabled()
    resolveSave({ ok: true, json: async () => ({}) })
    await waitFor(() => expect(screen.getByTestId('security-save')).toHaveTextContent('Updated!'))
  })
})
