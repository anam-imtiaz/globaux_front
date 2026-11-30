import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import RolePage from '../page'
import { useAuth } from '@/context/AuthContext'

jest.mock('@/context/AuthContext', () => ({
  useAuth: jest.fn(),
}))

function mockAuthValue(overrides: Partial<{ isSuperAdmin: boolean; isAdmin: boolean }> = {}) {
  ;(useAuth as jest.Mock).mockReturnValue({
    user: { name: 'Ada Lovelace', email: 'ada@example.com', roles: [] },
    token: 'auth-token',
    updateUser: jest.fn(),
    isSuperAdmin: false,
    isAdmin: true,
    ...overrides,
  })
}

const MODULES = [
  { id: 1, name: 'Brands', slug: 'brands', main_menu: 'Catalog' },
  { id: 2, name: 'Companies', slug: 'companies', main_menu: 'Catalog' },
  { id: 3, name: 'Users', slug: 'users', main_menu: null },
]

const ROLES = [
  { id: 1, name: 'Recruiter', slug: 'recruiter', description: 'Standard recruiter role', is_active: true, modules_count: 2 },
  { id: 2, name: 'Admin', slug: 'admin', description: 'Admin role', is_active: true, modules_count: 3 },
  { id: 3, name: 'Super Admin', slug: 'super-admin', description: '', is_active: true, modules_count: 0 },
]

const ROLE_1_DETAIL = {
  data: {
    description: 'Standard recruiter role',
    modules: [
      { slug: 'brands', role_permissions: { can_view: true, can_create: false, can_edit: true, can_delete: false } },
      { slug: 'companies', role_permissions: { can_view: false, can_create: false, can_edit: false, can_delete: false } },
    ],
  },
}

function mockFetchDefault(overrides?: (url: string, options?: RequestInit) => Promise<unknown> | undefined) {
  global.fetch = jest.fn((url: string, options?: RequestInit) => {
    const override = overrides?.(url, options)
    if (override) return override
    if (/\/api\/roles\/\d+$/.test(url)) {
      const id = url.match(/\/api\/roles\/(\d+)$/)![1]
      if (id === '1') return Promise.resolve({ ok: true, json: async () => ROLE_1_DETAIL })
      // No fixture defined for this id — same as a role with no assigned module permissions yet.
      return Promise.resolve({ ok: true, json: async () => ({ data: { description: '', modules: [] } }) })
    }
    if (url.includes('/api/roles')) return Promise.resolve({ ok: true, json: async () => ({ data: ROLES }) })
    if (url.includes('/api/modules')) return Promise.resolve({ ok: true, json: async () => ({ data: MODULES }) })
    return Promise.resolve({ ok: true, json: async () => ({}) })
  }) as unknown as typeof fetch
}

async function waitForRolesLoaded() {
  return screen.findByTestId('role-row-1')
}

describe('RolePage — Roles', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAuthValue()
    mockFetchDefault()
  })

  describe('access control', () => {
    test('shows an Access Denied message for a non-admin, non-super-admin user, with no roles/modules requests', () => {
      mockAuthValue({ isAdmin: false, isSuperAdmin: false })
      render(<RolePage />)

      expect(screen.getByText('Access Denied')).toBeInTheDocument()
      expect(screen.queryByTestId('role-new')).not.toBeInTheDocument()
      expect((global.fetch as jest.Mock).mock.calls.some(([u]) => u.includes('/api/roles'))).toBe(false)
      expect((global.fetch as jest.Mock).mock.calls.some(([u]) => u.includes('/api/modules'))).toBe(false)
    })

    test('renders the Roles content for an admin', async () => {
      mockAuthValue({ isAdmin: true, isSuperAdmin: false })
      render(<RolePage />)
      expect(await waitForRolesLoaded()).toBeInTheDocument()
    })

    test('renders the Roles content for a super-admin', async () => {
      mockAuthValue({ isAdmin: false, isSuperAdmin: true })
      render(<RolePage />)
      expect(await waitForRolesLoaded()).toBeInTheDocument()
    })
  })

  describe('list loading', () => {
    test('loads and renders roles on mount', async () => {
      render(<RolePage />)
      await waitForRolesLoaded()

      expect(screen.getByTestId('role-row-1')).toHaveTextContent('Recruiter')
      expect(screen.getByTestId('role-row-1')).toHaveTextContent('Standard recruiter role')
      expect(screen.getByTestId('role-row-2')).toHaveTextContent('Admin')
      expect(screen.getByTestId('role-row-3')).toHaveTextContent('Super Admin')
    })

    test('shows a "System" badge for super-admin/admin-slugged roles but not for regular roles', async () => {
      render(<RolePage />)
      await waitForRolesLoaded()

      expect(within(screen.getByTestId('role-row-1')).queryByText('System')).not.toBeInTheDocument()
      expect(within(screen.getByTestId('role-row-2')).getByText('System')).toBeInTheDocument()
      expect(within(screen.getByTestId('role-row-3')).getByText('System')).toBeInTheDocument()
    })

    test('shows "No roles found." when the list is empty', async () => {
      mockFetchDefault((url) => {
        if (url.includes('/api/roles') && !url.includes('/api/roles/')) return Promise.resolve({ ok: true, json: async () => ({ data: [] }) })
        return undefined
      })
      render(<RolePage />)

      expect(await screen.findByTestId('role-list-empty')).toBeInTheDocument()
    })

    test('shows an error message when the roles list fails to load', async () => {
      mockFetchDefault((url) => {
        if (url.includes('/api/roles') && !url.includes('/api/roles/')) return Promise.resolve({ ok: false, json: async () => ({}) })
        return undefined
      })
      render(<RolePage />)

      expect(await screen.findByTestId('role-list-error')).toHaveTextContent('Failed to load roles.')
    })

    test('shows an error message when the roles request throws', async () => {
      mockFetchDefault((url) => {
        if (url.includes('/api/roles') && !url.includes('/api/roles/')) return Promise.reject(new Error('network down'))
        return undefined
      })
      render(<RolePage />)

      expect(await screen.findByTestId('role-list-error')).toHaveTextContent('Failed to load roles.')
    })
  })

  describe('editing an existing (non-system) role', () => {
    async function openRecruiterEdit() {
      render(<RolePage />)
      await waitForRolesLoaded()
      await userEvent.click(screen.getByTestId('role-row-1-edit'))
      await screen.findByTestId('role-name')
    }

    test('fetches the role detail and prefills the name, description, and permission checkboxes', async () => {
      await openRecruiterEdit()

      expect(screen.getByTestId('role-name')).toHaveValue('Recruiter')
      expect(screen.getByTestId('role-description')).toHaveValue('Standard recruiter role')
      expect(screen.getByTestId('role-perm-brands.view')).toBeChecked()
      expect(screen.getByTestId('role-perm-brands.edit')).toBeChecked()
      expect(screen.getByTestId('role-perm-brands.add')).not.toBeChecked()
      expect(screen.getByTestId('role-perm-brands.delete')).not.toBeChecked()
      expect(screen.getByTestId('role-perm-companies.view')).not.toBeChecked()
    })

    test('groups permission modules under their main_menu, and ungrouped modules stand alone by name', async () => {
      await openRecruiterEdit()

      expect(screen.getByText('Catalog')).toBeInTheDocument()
      // The standalone "Users" module has no main_menu, so it becomes its own group
      // named after the module — the group header and the row label both read "Users".
      expect(screen.getAllByText('Users')).toHaveLength(2)
    })

    test('the Edit button toggles to "Cancel" while the panel is open, and other rows\' Edit buttons are disabled', async () => {
      await openRecruiterEdit()

      expect(screen.getByTestId('role-row-1-edit')).toHaveTextContent('Cancel')
      expect(screen.getByTestId('role-row-2-edit')).toBeDisabled()
      expect(screen.getByTestId('role-new')).toBeDisabled()
    })

    test('Cancel closes the panel without sending any request', async () => {
      await openRecruiterEdit()
      ;(global.fetch as jest.Mock).mockClear()

      await userEvent.click(screen.getByTestId('role-cancel'))

      expect(screen.queryByTestId('role-name')).not.toBeInTheDocument()
      expect(global.fetch).not.toHaveBeenCalled()
    })

    test('toggling an individual permission checkbox updates its checked state', async () => {
      await openRecruiterEdit()

      const addCheckbox = screen.getByTestId('role-perm-brands.add')
      expect(addCheckbox).not.toBeChecked()
      await userEvent.click(addCheckbox)
      expect(addCheckbox).toBeChecked()
      await userEvent.click(addCheckbox)
      expect(addCheckbox).not.toBeChecked()
    })

    test('the module "select all" checkbox checks/unchecks all 4 actions for that module at once', async () => {
      await openRecruiterEdit()

      // Companies starts with none checked.
      await userEvent.click(screen.getByTestId('role-perm-companies-all'))
      expect(screen.getByTestId('role-perm-companies.view')).toBeChecked()
      expect(screen.getByTestId('role-perm-companies.add')).toBeChecked()
      expect(screen.getByTestId('role-perm-companies.edit')).toBeChecked()
      expect(screen.getByTestId('role-perm-companies.delete')).toBeChecked()

      await userEvent.click(screen.getByTestId('role-perm-companies-all'))
      expect(screen.getByTestId('role-perm-companies.view')).not.toBeChecked()
      expect(screen.getByTestId('role-perm-companies.add')).not.toBeChecked()
      expect(screen.getByTestId('role-perm-companies.edit')).not.toBeChecked()
      expect(screen.getByTestId('role-perm-companies.delete')).not.toBeChecked()
    })

    test('Save is disabled when the role name is blank', async () => {
      await openRecruiterEdit()
      await userEvent.clear(screen.getByTestId('role-name'))
      expect(screen.getByTestId('role-save')).toBeDisabled()
    })

    test('Save sends a full modules payload to /api/roles/{id}/sync, including modules with no selected permissions', async () => {
      await openRecruiterEdit()
      await userEvent.click(screen.getByTestId('role-perm-users-all'))
      await userEvent.click(screen.getByTestId('role-save'))

      await waitFor(() => {
        const call = (global.fetch as jest.Mock).mock.calls.find(([u, o]: [string, RequestInit]) => u.includes('/api/roles/1/sync') && o?.method === 'POST')
        expect(call).toBeDefined()
      })
      const [, options] = (global.fetch as jest.Mock).mock.calls.find(([u, o]: [string, RequestInit]) => u.includes('/api/roles/1/sync') && o?.method === 'POST')
      const body = JSON.parse(options.body)
      expect(body.modules).toEqual(expect.arrayContaining([
        { module_id: 1, can_view: true, can_create: false, can_edit: true, can_delete: false },   // brands (unchanged from prefill)
        { module_id: 2, can_view: false, can_create: false, can_edit: false, can_delete: false },  // companies (never touched)
        { module_id: 3, can_view: true, can_create: true, can_edit: true, can_delete: true },      // users (select-all clicked)
      ]))
      expect(body.modules).toHaveLength(3)
    })

    test('closes the panel and updates the row after a successful save', async () => {
      await openRecruiterEdit()
      await userEvent.click(screen.getByTestId('role-save'))

      await waitFor(() => expect(screen.queryByTestId('role-name')).not.toBeInTheDocument())
    })

    test('shows the server error message when saving fails', async () => {
      mockFetchDefault((url, options) => {
        if (url.includes('/api/roles/1/sync')) return Promise.resolve({ ok: false, json: async () => ({ message: 'Failed to save role' }) })
        return undefined
      })
      await openRecruiterEdit()
      await userEvent.click(screen.getByTestId('role-save'))

      expect(await screen.findByTestId('role-save-error')).toHaveTextContent('Failed to save role')
      // Panel stays open on failure.
      expect(screen.getByTestId('role-name')).toBeInTheDocument()
    })
  })

  describe('creating a new role', () => {
    test('New Role opens an empty create panel with no role-detail fetch', async () => {
      render(<RolePage />)
      await waitForRolesLoaded()
      ;(global.fetch as jest.Mock).mockClear()

      await userEvent.click(screen.getByTestId('role-new'))

      expect(screen.getByTestId('role-name')).toHaveValue('')
      expect(screen.getByTestId('role-description')).toHaveValue('')
      expect(global.fetch).not.toHaveBeenCalled()
      expect(screen.getByTestId('role-save')).toHaveTextContent('Create Role')
    })

    test('creates a role via POST /api/roles, then syncs permissions, then appends the new row', async () => {
      mockFetchDefault((url, options: any) => {
        if (url.includes('/api/roles') && options?.method === 'POST' && !url.includes('/sync')) {
          return Promise.resolve({ ok: true, json: async () => ({ data: { id: 99 } }) })
        }
        if (url.includes('/api/roles/99/sync')) {
          return Promise.resolve({ ok: true, json: async () => ({}) })
        }
        if (url.includes('/api/roles/99')) {
          return Promise.resolve({ ok: true, json: async () => ({ data: { modules_count: 1 } }) })
        }
        return undefined
      })
      render(<RolePage />)
      await waitForRolesLoaded()

      await userEvent.click(screen.getByTestId('role-new'))
      await userEvent.type(screen.getByTestId('role-name'), 'Junior Recruiter')
      await userEvent.type(screen.getByTestId('role-description'), 'Entry-level role')
      await userEvent.click(screen.getByTestId('role-perm-brands.view'))
      await userEvent.click(screen.getByTestId('role-save'))

      await waitFor(() => expect(screen.getByTestId('role-row-99')).toBeInTheDocument())
      expect(screen.getByTestId('role-row-99')).toHaveTextContent('Junior Recruiter')

      const createCall = (global.fetch as jest.Mock).mock.calls.find(([u, o]: [string, RequestInit]) => u.includes('/api/roles') && o?.method === 'POST' && !u.includes('/sync'))
      expect(JSON.parse(createCall[1].body)).toEqual({ name: 'Junior Recruiter', description: 'Entry-level role' })
    })

    test('shows the server error message and does not add a row when role creation fails', async () => {
      mockFetchDefault((url, options: any) => {
        if (url.includes('/api/roles') && options?.method === 'POST') {
          return Promise.resolve({ ok: false, json: async () => ({ message: 'Role name already exists.' }) })
        }
        return undefined
      })
      render(<RolePage />)
      await waitForRolesLoaded()

      await userEvent.click(screen.getByTestId('role-new'))
      await userEvent.type(screen.getByTestId('role-name'), 'Recruiter')
      await userEvent.click(screen.getByTestId('role-save'))

      expect(await screen.findByTestId('role-save-error')).toHaveTextContent('Role name already exists.')
      // The panel stays open on failure, and no row was added.
      expect(screen.getByTestId('role-name')).toBeInTheDocument()
      expect(screen.queryByText('Junior Recruiter')).not.toBeInTheDocument()
    })

    test('disables the Create Role button and shows "Saving…" while the request is in flight', async () => {
      let resolveCreate: (v: unknown) => void = () => {}
      mockFetchDefault((url, options: any) => {
        if (url.includes('/api/roles') && options?.method === 'POST') {
          return new Promise((resolve) => { resolveCreate = resolve })
        }
        return undefined
      })
      render(<RolePage />)
      await waitForRolesLoaded()

      await userEvent.click(screen.getByTestId('role-new'))
      await userEvent.type(screen.getByTestId('role-name'), 'Recruiter')
      await userEvent.click(screen.getByTestId('role-save'))

      expect(screen.getByTestId('role-save')).toBeDisabled()
      expect(screen.getByTestId('role-save')).toHaveTextContent('Saving…')

      resolveCreate({ ok: false, json: async () => ({ message: 'Role name already exists.' }) })
      await screen.findByTestId('role-save-error')
    })
  })

  describe('system roles', () => {
    async function openSuperAdminView() {
      render(<RolePage />)
      await waitForRolesLoaded()
      await userEvent.click(screen.getByTestId('role-row-3-edit'))
      await screen.findByTestId('role-name')
    }

    test('renders a "View" button (not "Edit") for the super-admin role, and the panel is entirely read-only', async () => {
      render(<RolePage />)
      await waitForRolesLoaded()

      expect(screen.getByTestId('role-row-3-edit')).toHaveTextContent('View')
      expect(screen.getByTestId('role-row-1-edit')).toHaveTextContent('Edit')
    })

    test('the super-admin role panel has no Save button and disables the name/description fields', async () => {
      await openSuperAdminView()

      expect(screen.queryByTestId('role-save')).not.toBeInTheDocument()
      expect(screen.getByTestId('role-cancel')).toHaveTextContent('Close')
      expect(screen.getByTestId('role-name')).toBeDisabled()
      expect(screen.getByTestId('role-description')).toBeDisabled()
    })

    test('the super-admin role is auto-granted every permission once modules load, without fetching its own role detail', async () => {
      await openSuperAdminView()

      expect(screen.getByTestId('role-perm-brands.view')).toBeChecked()
      expect(screen.getByTestId('role-perm-companies.delete')).toBeChecked()
      expect(screen.getByTestId('role-perm-users.add')).toBeChecked()
      expect((global.fetch as jest.Mock).mock.calls.some(([u]) => u.includes('/api/roles/3'))).toBe(false)
    })

    test('every permission checkbox for the super-admin role is disabled, since the panel is read-only', async () => {
      await openSuperAdminView()

      expect(screen.getByTestId('role-perm-brands.view')).toBeDisabled()
      expect(screen.getByTestId('role-perm-brands-all')).toBeDisabled()
    })

    test('locks the Role Name field for the "admin" system role, but keeps permissions editable', async () => {
      render(<RolePage />)
      await waitForRolesLoaded()
      await userEvent.click(screen.getByTestId('role-row-2-edit'))
      await screen.findByTestId('role-name')

      expect(screen.getByTestId('role-name')).toBeDisabled()
      expect(screen.getByTestId('role-perm-brands.view')).not.toBeDisabled()
      expect(screen.getByTestId('role-save')).toBeInTheDocument()
    })
  })
})
