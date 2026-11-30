import { render, screen, waitFor } from '@testing-library/react'
import Sidebar from '../Sidebar'
import { useAuth } from '@/context/AuthContext'
import { useSidebar } from '@/context/SidebarContext'
import { usePathname } from 'next/navigation'

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
}))

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

jest.mock('@/context/SidebarContext', () => ({
  useSidebar: jest.fn(),
}))

const SALES_MODULES = [
  { id: 1, name: 'My Account', slug: 'my-account', main_menu: 'Sales', sort_order: 1, is_active: true },
  { id: 2, name: 'View Account', slug: 'view-account', main_menu: 'Sales', sort_order: 2, is_active: true },
]

function mockAuthValue(overrides: Partial<Record<string, unknown>> = {}) {
  ;(useAuth as jest.Mock).mockReturnValue({
    user: { first_name: 'Ann', last_name: 'Admin', email: 'ann@example.com' },
    isLoading: false,
    isSuperAdmin: true,
    isAdmin: true,
    isAssociate: false,
    hasPermission: () => true,
    logout: jest.fn(),
    ...overrides,
  })
}

function mockFetchModules() {
  global.fetch = jest.fn(() =>
    Promise.resolve({ json: async () => ({ modules: SALES_MODULES }) })
  ) as unknown as typeof fetch
}

describe('Sidebar active-route highlighting', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAuthValue()
    mockFetchModules()
    ;(useSidebar as jest.Mock).mockReturnValue({ collapsed: false, toggle: jest.fn() })
  })

  test('highlights only "My Account" — not "View Account" — while on /accounts/my', async () => {
    ;(usePathname as jest.Mock).mockReturnValue('/accounts/my')
    render(<Sidebar />)

    const myAccountLink = await screen.findByText('My Account')
    const viewAccountLink = screen.getByText('View Account')

    await waitFor(() => {
      expect(myAccountLink.closest('a')).toHaveClass('bg-brand-navy')
    })
    expect(viewAccountLink.closest('a')).not.toHaveClass('bg-brand-navy')
  })

  test('highlights only "View Account" — not "My Account" — while on /accounts', async () => {
    ;(usePathname as jest.Mock).mockReturnValue('/accounts')
    render(<Sidebar />)

    const myAccountLink = await screen.findByText('My Account')
    const viewAccountLink = screen.getByText('View Account')

    await waitFor(() => {
      expect(viewAccountLink.closest('a')).toHaveClass('bg-brand-navy')
    })
    expect(myAccountLink.closest('a')).not.toHaveClass('bg-brand-navy')
  })

  test('still highlights "View Account" on its own sub-routes, e.g. /accounts/view', async () => {
    ;(usePathname as jest.Mock).mockReturnValue('/accounts/view')
    render(<Sidebar />)

    const viewAccountLink = await screen.findByText('View Account')
    await waitFor(() => {
      expect(viewAccountLink.closest('a')).toHaveClass('bg-brand-navy')
    })
  })
})

describe('Sidebar Settings/Role visibility', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchModules()
    ;(useSidebar as jest.Mock).mockReturnValue({ collapsed: false, toggle: jest.fn() })
    ;(usePathname as jest.Mock).mockReturnValue('/dashboard')
  })

  test('shows the Settings/Role link for an admin', async () => {
    mockAuthValue({ isSuperAdmin: false, isAdmin: true })
    render(<Sidebar />)

    await screen.findByText('My Account')
    expect(screen.getByText('Settings')).toBeInTheDocument()
    expect(screen.getByText('Role')).toBeInTheDocument()
  })

  test('shows the Settings/Role link for a super-admin', async () => {
    mockAuthValue({ isSuperAdmin: true, isAdmin: false })
    render(<Sidebar />)

    await screen.findByText('My Account')
    expect(screen.getByText('Role')).toBeInTheDocument()
  })

  test('hides the Role link — and the whole Settings group — for an associate with no admin role', async () => {
    mockAuthValue({ isSuperAdmin: false, isAdmin: false, isAssociate: true })
    render(<Sidebar />)

    await screen.findByText('My Account')
    expect(screen.queryByText('Role')).not.toBeInTheDocument()
    expect(screen.queryByText('Settings')).not.toBeInTheDocument()
  })
})
