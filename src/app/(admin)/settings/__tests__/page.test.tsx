import { render, screen } from '@testing-library/react'
import SettingsPage from '../page'
import { useAuth } from '@/context/AuthContext'

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

function mockAuthValue(overrides: Partial<Record<string, unknown>> = {}) {
  ;(useAuth as jest.Mock).mockReturnValue({
    isAdmin: false,
    isSuperAdmin: false,
    ...overrides,
  })
}

describe('SettingsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  test('shows the Roles & Permissions card for an admin', () => {
    mockAuthValue({ isAdmin: true })
    render(<SettingsPage />)
    expect(screen.getByTestId('settings-role-link')).toBeInTheDocument()
  })

  test('shows the Roles & Permissions card for a super-admin', () => {
    mockAuthValue({ isSuperAdmin: true })
    render(<SettingsPage />)
    expect(screen.getByTestId('settings-role-link')).toBeInTheDocument()
  })

  test('hides the Roles & Permissions card for an associate — they have no permission to manage roles', () => {
    mockAuthValue({ isAdmin: false, isSuperAdmin: false })
    render(<SettingsPage />)
    expect(screen.queryByTestId('settings-role-link')).not.toBeInTheDocument()
    expect(screen.queryByText('Roles & Permissions')).not.toBeInTheDocument()
  })
})
