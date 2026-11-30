import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ProfilePage from '../page'

const updateUser = jest.fn()
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { name: 'Ada Lovelace', email: 'ada@example.com', roles: [] },
    token: 'auth-token',
    updateUser,
    isSuperAdmin: false,
    isAdmin: false,
  }),
}))

const PROFILE_RESPONSE = {
  user: {
    first_name: 'Ada',
    last_name: 'Lovelace',
    username: 'ada',
    email: 'ada@example.com',
    profile_picture: '',
  },
}

function mockFetchDefault() {
  global.fetch = jest.fn((url: string) => {
    if (url.includes('/api/auth/me')) {
      return Promise.resolve({ ok: true, json: async () => PROFILE_RESPONSE })
    }
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

describe('ProfilePage — Profile tab', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchDefault()
  })

  test('loads and displays the current profile from /api/auth/me', async () => {
    render(<ProfilePage />)

    await waitFor(() => expect(screen.getByTestId('profile-first_name')).toHaveValue('Ada'))
    expect(screen.getByTestId('profile-last_name')).toHaveValue('Lovelace')
    expect(screen.getByTestId('profile-username')).toHaveValue('ada')
    expect(screen.getByTestId('profile-email')).toHaveValue('ada@example.com')
  })

  test('shows a load error if /api/auth/me fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, json: async () => ({}) }) as unknown as typeof fetch
    render(<ProfilePage />)

    expect(await screen.findByTestId('profile-error')).toHaveTextContent('Could not load profile. Please try again.')
  })

  test('rejects an invalid email on save without calling the API', async () => {
    render(<ProfilePage />)
    await waitFor(() => expect(screen.getByTestId('profile-email')).toHaveValue('ada@example.com'))

    const emailInput = screen.getByTestId('profile-email')
    await userEvent.clear(emailInput)
    await userEvent.type(emailInput, 'not-an-email')
    await userEvent.click(screen.getByTestId('profile-save'))

    expect(await screen.findByTestId('profile-error')).toHaveTextContent('Please enter a valid Email address.')
    const profileSaveCalls = (global.fetch as jest.Mock).mock.calls.filter(([url]) => url.includes('/api/auth/profile'))
    expect(profileSaveCalls).toHaveLength(0)
  })

  test('shows an inline error on blur for an invalid email', async () => {
    render(<ProfilePage />)
    await waitFor(() => expect(screen.getByTestId('profile-email')).toHaveValue('ada@example.com'))

    const emailInput = screen.getByTestId('profile-email')
    await userEvent.clear(emailInput)
    await userEvent.type(emailInput, 'bad-email')
    await userEvent.tab()

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
  })

  test('saves profile fields as JSON when no avatar file is selected', async () => {
    render(<ProfilePage />)
    await waitFor(() => expect(screen.getByTestId('profile-first_name')).toHaveValue('Ada'))

    const firstName = screen.getByTestId('profile-first_name')
    await userEvent.clear(firstName)
    await userEvent.type(firstName, 'Augusta')
    await userEvent.click(screen.getByTestId('profile-save'))

    await waitFor(() => {
      const call = (global.fetch as jest.Mock).mock.calls.find(([url]) => url.includes('/api/auth/profile'))
      expect(call).toBeDefined()
    })
    const [url, options] = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/auth/profile'))
    expect(url).toContain('/api/auth/profile')
    expect(options.method).toBe('POST')
    expect(options.headers['Content-Type']).toBe('application/json')
    expect(options.headers.Authorization).toBe('Bearer auth-token')
    expect(JSON.parse(options.body)).toEqual({
      first_name: 'Augusta',
      last_name: 'Lovelace',
      username: 'ada',
      email: 'ada@example.com',
    })
  })

  test('shows "Saved!" and calls updateUser after a successful save', async () => {
    render(<ProfilePage />)
    await waitFor(() => expect(screen.getByTestId('profile-first_name')).toHaveValue('Ada'))

    await userEvent.click(screen.getByTestId('profile-save'))

    await waitFor(() => expect(screen.getByTestId('profile-save')).toHaveTextContent('Saved!'))
    expect(updateUser).toHaveBeenCalled()
    const updatePayload = updateUser.mock.calls[0][0]
    expect(updatePayload).not.toHaveProperty('roles')
    expect(updatePayload).not.toHaveProperty('permissions')
  })

  test('sends a multipart request including profile_picture when an avatar is selected', async () => {
    render(<ProfilePage />)
    await waitFor(() => expect(screen.getByTestId('profile-first_name')).toHaveValue('Ada'))

    const file = new File(['binary-image-data'], 'avatar.png', { type: 'image/png' })
    await userEvent.upload(screen.getByTestId('profile-avatar-input'), file)
    await userEvent.click(screen.getByTestId('profile-save'))

    await waitFor(() => {
      const call = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/auth/profile'))
      expect(call).toBeDefined()
    })
    const [, options] = (global.fetch as jest.Mock).mock.calls.find(([u]) => u.includes('/api/auth/profile'))
    expect(options.headers['Content-Type']).toBeUndefined()
    expect(options.body).toBeInstanceOf(FormData)
    expect((options.body as FormData).get('profile_picture')).toBeInstanceOf(File)
    expect(((options.body as FormData).get('profile_picture') as File).name).toBe('avatar.png')
  })

  test('shows the server error message when the save request fails', async () => {
    global.fetch = jest.fn((url: string) => {
      if (url.includes('/api/auth/me')) return Promise.resolve({ ok: true, json: async () => PROFILE_RESPONSE })
      return Promise.resolve({ ok: false, json: async () => ({ message: 'Username already taken.' }) })
    }) as unknown as typeof fetch

    render(<ProfilePage />)
    await waitFor(() => expect(screen.getByTestId('profile-first_name')).toHaveValue('Ada'))
    await userEvent.click(screen.getByTestId('profile-save'))

    expect(await screen.findByTestId('profile-error')).toHaveTextContent('Username already taken.')
  })

  test('disables the save button while a save is in progress', async () => {
    let resolveSave: (v: unknown) => void = () => {}
    global.fetch = jest.fn((url: string) => {
      if (url.includes('/api/auth/me')) return Promise.resolve({ ok: true, json: async () => PROFILE_RESPONSE })
      return new Promise((resolve) => { resolveSave = resolve })
    }) as unknown as typeof fetch

    render(<ProfilePage />)
    await waitFor(() => expect(screen.getByTestId('profile-first_name')).toHaveValue('Ada'))
    await userEvent.click(screen.getByTestId('profile-save'))

    expect(screen.getByTestId('profile-save')).toBeDisabled()
    resolveSave({ ok: true, json: async () => PROFILE_RESPONSE })
    await waitFor(() => expect(screen.getByTestId('profile-save')).not.toBeDisabled())
  })
})
