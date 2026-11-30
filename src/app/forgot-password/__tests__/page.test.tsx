import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ForgotPasswordPage from '../page'

let mockSearchParams = new URLSearchParams()
jest.mock('next/navigation', () => ({
  useSearchParams: () => mockSearchParams,
}))

describe('ForgotPasswordPage - request step', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSearchParams = new URLSearchParams()
    global.fetch = jest.fn()
  })

  test('blocks submission with an empty email and shows a banner error', async () => {
    render(<ForgotPasswordPage />)
    await userEvent.click(screen.getByTestId('forgot-submit'))

    expect(await screen.findByTestId('forgot-error')).toHaveTextContent('Please enter a valid email address.')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('blocks submission with a malformed email and shows a banner error', async () => {
    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('forgot-email'), 'not-an-email')
    await userEvent.click(screen.getByTestId('forgot-submit'))

    expect(await screen.findByTestId('forgot-error')).toHaveTextContent('Please enter a valid email address.')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('shows an inline error on blur for a malformed email', async () => {
    render(<ForgotPasswordPage />)
    const input = screen.getByTestId('forgot-email')
    await userEvent.type(input, 'not-an-email')
    await userEvent.tab()

    expect(await screen.findByTestId('forgot-email-error')).toHaveTextContent('Enter a valid email address')
  })

  test('does not show an inline error before the field has been touched', () => {
    render(<ForgotPasswordPage />)
    expect(screen.queryByTestId('forgot-email-error')).not.toBeInTheDocument()
  })

  test('submits a valid email to the forgot-password endpoint', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({}) })

    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('forgot-email'), 'user@example.com')
    await userEvent.click(screen.getByTestId('forgot-submit'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/auth/forgot-password')
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body)).toEqual({ email: 'user@example.com' })
  })

  test('shows a generic, account-existence-blind success message', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({}) })

    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('forgot-email'), 'user@example.com')
    await userEvent.click(screen.getByTestId('forgot-submit'))

    const success = await screen.findByTestId('forgot-success')
    expect(success).toHaveTextContent('If an account exists for')
    expect(success).toHaveTextContent('user@example.com')
    expect(success).toHaveTextContent("you'll receive a password reset link shortly")
  })

  test('shows the same success message regardless of whether the account exists', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({}) })

    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('forgot-email'), 'unknown@example.com')
    await userEvent.click(screen.getByTestId('forgot-submit'))

    expect(await screen.findByTestId('forgot-success')).toHaveTextContent('If an account exists for')
  })

  test('shows the server error message when the API rejects the request', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      json: async () => ({ message: 'Too many requests, try again later.' }),
    })

    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('forgot-email'), 'user@example.com')
    await userEvent.click(screen.getByTestId('forgot-submit'))

    expect(await screen.findByTestId('forgot-error')).toHaveTextContent('Too many requests, try again later.')
    expect(screen.queryByTestId('forgot-success')).not.toBeInTheDocument()
  })

  test('falls back to a generic error message when the API gives none', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: false, json: async () => ({}) })

    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('forgot-email'), 'user@example.com')
    await userEvent.click(screen.getByTestId('forgot-submit'))

    expect(await screen.findByTestId('forgot-error')).toHaveTextContent('Something went wrong. Please try again.')
  })

  test('shows a network-error message when fetch throws', async () => {
    ;(global.fetch as jest.Mock).mockRejectedValue(new Error('offline'))

    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('forgot-email'), 'user@example.com')
    await userEvent.click(screen.getByTestId('forgot-submit'))

    expect(await screen.findByTestId('forgot-error')).toHaveTextContent('Unable to reach the server. Please try again.')
  })

  test('disables the submit button while the request is in flight', async () => {
    let resolveFetch: (v: unknown) => void = () => {}
    ;(global.fetch as jest.Mock).mockReturnValue(new Promise((resolve) => { resolveFetch = resolve }))

    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('forgot-email'), 'user@example.com')
    await userEvent.click(screen.getByTestId('forgot-submit'))

    expect(screen.getByTestId('forgot-submit')).toBeDisabled()
    resolveFetch({ ok: true, json: async () => ({}) })
    expect(await screen.findByTestId('forgot-success')).toBeInTheDocument()
  })
})

describe('ForgotPasswordPage - reset step (arrived via emailed link)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSearchParams = new URLSearchParams('token=abc123&email=user%40example.com')
    global.fetch = jest.fn()
  })

  test('renders the set-new-password form instead of the request form', () => {
    render(<ForgotPasswordPage />)
    expect(screen.getByTestId('reset-new-password')).toBeInTheDocument()
    expect(screen.getByTestId('reset-confirm-password')).toBeInTheDocument()
    expect(screen.queryByTestId('forgot-email')).not.toBeInTheDocument()
  })

  test('blocks submission when the password does not meet the requirements', async () => {
    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('reset-new-password'), 'weak')
    await userEvent.type(screen.getByTestId('reset-confirm-password'), 'weak')
    await userEvent.click(screen.getByTestId('reset-submit'))

    expect(await screen.findByTestId('reset-error')).toHaveTextContent('New password does not meet the requirements.')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('blocks submission when the passwords do not match', async () => {
    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('reset-new-password'), 'Str0ng!Pass')
    await userEvent.type(screen.getByTestId('reset-confirm-password'), 'Str0ng!Pass2')
    await userEvent.click(screen.getByTestId('reset-submit'))

    expect(await screen.findByTestId('reset-error')).toHaveTextContent('Passwords do not match.')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  test('submits the token, email and new password to the reset-password endpoint', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({}) })

    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('reset-new-password'), 'Str0ng!Pass')
    await userEvent.type(screen.getByTestId('reset-confirm-password'), 'Str0ng!Pass')
    await userEvent.click(screen.getByTestId('reset-submit'))

    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
    const [url, options] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/auth/reset-password')
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body)).toEqual({
      token: 'abc123',
      email: 'user@example.com',
      password: 'Str0ng!Pass',
      password_confirmation: 'Str0ng!Pass',
    })
  })

  test('shows a success state and a link back to sign in after a successful reset', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({}) })

    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('reset-new-password'), 'Str0ng!Pass')
    await userEvent.type(screen.getByTestId('reset-confirm-password'), 'Str0ng!Pass')
    await userEvent.click(screen.getByTestId('reset-submit'))

    expect(await screen.findByTestId('reset-success')).toHaveTextContent('Password reset')
    expect(screen.getByRole('link', { name: /back to sign in/i })).toHaveAttribute('href', '/login')
  })

  test('shows the server error message when the token is invalid or expired', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      json: async () => ({ message: 'This password reset token is invalid.' }),
    })

    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('reset-new-password'), 'Str0ng!Pass')
    await userEvent.type(screen.getByTestId('reset-confirm-password'), 'Str0ng!Pass')
    await userEvent.click(screen.getByTestId('reset-submit'))

    expect(await screen.findByTestId('reset-error')).toHaveTextContent('This password reset token is invalid.')
    expect(screen.queryByTestId('reset-success')).not.toBeInTheDocument()
  })

  test('shows an invalid-link error when the email is missing from the link', async () => {
    mockSearchParams = new URLSearchParams('token=abc123')
    render(<ForgotPasswordPage />)
    await userEvent.type(screen.getByTestId('reset-new-password'), 'Str0ng!Pass')
    await userEvent.type(screen.getByTestId('reset-confirm-password'), 'Str0ng!Pass')
    await userEvent.click(screen.getByTestId('reset-submit'))

    expect(await screen.findByTestId('reset-error')).toHaveTextContent('This reset link is invalid or has expired. Please request a new one.')
    expect(global.fetch).not.toHaveBeenCalled()
  })
})
