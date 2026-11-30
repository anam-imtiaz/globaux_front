import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PasswordExpiredPage from '../page'
import { setPendingPasswordReset, clearPendingPasswordReset } from '@/lib/auth'

const push = jest.fn()
const replace = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
}))

const login = jest.fn()
const logout = jest.fn()
const clearPasswordExpired = jest.fn()
let mockAuth: {
  token: string | null
  user: { first_name?: string; name?: string } | null
  passwordExpired: boolean
  isLoading: boolean
  clearPasswordExpired: jest.Mock
  login: jest.Mock
  logout: jest.Mock
}
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => mockAuth,
}))

const VALID_NEW_PW = 'NewPass1!'

async function fillPasswords(current: string, next: string, confirm: string) {
  if (current) await userEvent.type(screen.getByTestId('expired-current-password'), current)
  if (next) await userEvent.type(screen.getByTestId('expired-new-password'), next)
  if (confirm) await userEvent.type(screen.getByTestId('expired-confirm-password'), confirm)
}

describe('PasswordExpiredPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    sessionStorage.clear()
    global.fetch = jest.fn()
    mockAuth = {
      token: 'session-token',
      user: { first_name: 'Ada' },
      passwordExpired: true,
      isLoading: false,
      clearPasswordExpired,
      login,
      logout,
    }
  })

  test('requires the current password before validating anything else', async () => {
    render(<PasswordExpiredPage />)
    await fillPasswords('', VALID_NEW_PW, VALID_NEW_PW)
    await userEvent.click(screen.getByTestId('expired-submit'))

    expect(await screen.findByTestId('expired-error')).toHaveTextContent('Enter your current password.')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test.each([
    ['short', 'Ab1!'],
    ['no uppercase', 'lowercase1!'],
    ['no number', 'NoNumber!'],
    ['no special character', 'NoSpecial1'],
  ])('rejects a new password that is %s', async (_label, badPassword) => {
    render(<PasswordExpiredPage />)
    await fillPasswords('CurrentPass1!', badPassword, badPassword)
    await userEvent.click(screen.getByTestId('expired-submit'))

    expect(await screen.findByTestId('expired-error')).toHaveTextContent('New password does not meet the requirements.')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('shows a live checklist of password strength rules as the user types', async () => {
    render(<PasswordExpiredPage />)
    await userEvent.type(screen.getByTestId('expired-new-password'), 'Ab1!5678')

    expect(screen.getByText('At least 8 characters')).toHaveClass('text-emerald-600')
    expect(screen.getByText('One uppercase letter')).toHaveClass('text-emerald-600')
    expect(screen.getByText('One number')).toHaveClass('text-emerald-600')
    expect(screen.getByText('One special character')).toHaveClass('text-emerald-600')
  })

  test('rejects mismatched new/confirm passwords', async () => {
    render(<PasswordExpiredPage />)
    await fillPasswords('CurrentPass1!', VALID_NEW_PW, 'Different1!')
    await userEvent.click(screen.getByTestId('expired-submit'))

    expect(await screen.findByTestId('expired-error')).toHaveTextContent('Passwords do not match.')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  describe('session mode (already authenticated, flagged expired)', () => {
    test('submits current/new password with a Bearer token and no username', async () => {
      ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({}) })

      render(<PasswordExpiredPage />)
      await fillPasswords('CurrentPass1!', VALID_NEW_PW, VALID_NEW_PW)
      await userEvent.click(screen.getByTestId('expired-submit'))

      await waitFor(() => expect(global.fetch).toHaveBeenCalled())
      const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
      expect(url).toContain('/api/auth/change-expired-password')
      expect(options.headers.Authorization).toBe('Bearer session-token')
      const body = JSON.parse(options.body)
      expect(body).toEqual({
        current_password: 'CurrentPass1!',
        password: VALID_NEW_PW,
        password_confirmation: VALID_NEW_PW,
      })
    })

    test('clears the expired flag and redirects to /dashboard on success', async () => {
      ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({}) })

      render(<PasswordExpiredPage />)
      await fillPasswords('CurrentPass1!', VALID_NEW_PW, VALID_NEW_PW)
      await userEvent.click(screen.getByTestId('expired-submit'))

      await waitFor(() => expect(clearPasswordExpired).toHaveBeenCalled())
      expect(replace).toHaveBeenCalledWith('/dashboard')
    })

    test('surfaces the server error message and does not redirect on failure', async () => {
      ;(global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        json: async () => ({ message: 'Current password is incorrect.' }),
      })

      render(<PasswordExpiredPage />)
      await fillPasswords('WrongCurrent1!', VALID_NEW_PW, VALID_NEW_PW)
      await userEvent.click(screen.getByTestId('expired-submit'))

      expect(await screen.findByTestId('expired-error')).toHaveTextContent('Current password is incorrect.')
      expect(replace).not.toHaveBeenCalled()
      expect(clearPasswordExpired).not.toHaveBeenCalled()
    })

    test('"Back to sign in" logs the user out and returns to /login', async () => {
      render(<PasswordExpiredPage />)
      await userEvent.click(screen.getByRole('button', { name: /back to sign in/i }))

      expect(logout).toHaveBeenCalled()
      expect(replace).toHaveBeenCalledWith('/login')
    })

    test('redirects to /dashboard if the password is not (or no longer) expired', () => {
      mockAuth = { ...mockAuth, passwordExpired: false }
      render(<PasswordExpiredPage />)
      expect(replace).toHaveBeenCalledWith('/dashboard')
    })
  })

  describe('pending mode (rejected login, no session yet)', () => {
    beforeEach(() => {
      mockAuth = { ...mockAuth, token: null, user: null }
      setPendingPasswordReset('pending-user')
    })

    test('includes the pending username and omits the Authorization header', async () => {
      ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({}) })

      render(<PasswordExpiredPage />)
      await fillPasswords('CurrentPass1!', VALID_NEW_PW, VALID_NEW_PW)
      await userEvent.click(screen.getByTestId('expired-submit'))

      await waitFor(() => expect(global.fetch).toHaveBeenCalled())
      const [, options] = (global.fetch as jest.Mock).mock.calls[0]
      expect(options.headers.Authorization).toBeUndefined()
      expect(JSON.parse(options.body)).toMatchObject({ username: 'pending-user' })
    })

    test('logs in directly and redirects to /dashboard when the API returns a token', async () => {
      ;(global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => ({ token: 'new-token', user: { name: 'Pending User' } }),
      })

      render(<PasswordExpiredPage />)
      await fillPasswords('CurrentPass1!', VALID_NEW_PW, VALID_NEW_PW)
      await userEvent.click(screen.getByTestId('expired-submit'))

      await waitFor(() => expect(login).toHaveBeenCalledWith('new-token', { name: 'Pending User' }, false, expect.any(Object)))
      expect(replace).toHaveBeenCalledWith('/dashboard')
      expect(sessionStorage.getItem('gs_pwd_reset_username')).toBeNull()
    })

    test('redirects to /login when the API does not return a token', async () => {
      ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({}) })

      render(<PasswordExpiredPage />)
      await fillPasswords('CurrentPass1!', VALID_NEW_PW, VALID_NEW_PW)
      await userEvent.click(screen.getByTestId('expired-submit'))

      await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'))
      expect(login).not.toHaveBeenCalled()
    })

    test('redirects to /login if there is no pending username and no session', () => {
      clearPendingPasswordReset()
      render(<PasswordExpiredPage />)
      expect(replace).toHaveBeenCalledWith('/login')
    })

    test('"Back to sign in" clears the pending username without logging out', async () => {
      render(<PasswordExpiredPage />)
      await userEvent.click(screen.getByRole('button', { name: /back to sign in/i }))

      expect(logout).not.toHaveBeenCalled()
      expect(replace).toHaveBeenCalledWith('/login')
      expect(sessionStorage.getItem('gs_pwd_reset_username')).toBeNull()
    })
  })
})
