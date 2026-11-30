import { test, expect } from '@playwright/test'
import { loginAs, mockJson } from './utils'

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

async function mockRolesAndModules(page: import('@playwright/test').Page) {
  await mockJson(page, '/api/roles', { body: { data: ROLES } })
  await mockJson(page, '/api/modules', { body: { data: MODULES } })
  await mockJson(page, '/api/roles/1', { body: ROLE_1_DETAIL })
}

async function loginAsAdmin(page: import('@playwright/test').Page, context: import('@playwright/test').BrowserContext, baseURL: string) {
  await loginAs(page, context, { baseURL, user: { roles: [{ slug: 'admin' }] } })
}

test.describe('Settings — Roles', () => {
  test('a regular (non-admin) user sees an Access Denied message instead of the roles list', async ({ page, context, baseURL }) => {
    await loginAs(page, context, { baseURL: baseURL!, user: { roles: [] } })

    await page.goto('/settings/role')

    await expect(page.getByText('Access Denied')).toBeVisible()
    await expect(page.getByTestId('role-new')).toHaveCount(0)
  })

  test('an admin sees the roles list with a System badge on system roles', async ({ page, context, baseURL }) => {
    await loginAsAdmin(page, context, baseURL!)
    await mockRolesAndModules(page)

    await page.goto('/settings/role')

    await expect(page.getByTestId('role-row-1')).toContainText('Recruiter')
    await expect(page.getByTestId('role-row-1')).not.toContainText('System')
    await expect(page.getByTestId('role-row-2')).toContainText('System')
    await expect(page.getByTestId('role-row-3')).toContainText('System')
  })

  test('shows an error message when the roles list fails to load', async ({ page, context, baseURL }) => {
    await loginAsAdmin(page, context, baseURL!)
    await mockJson(page, '/api/roles', { status: 500, body: {} })
    await mockJson(page, '/api/modules', { body: { data: MODULES } })

    await page.goto('/settings/role')

    await expect(page.getByTestId('role-list-error')).toHaveText('Failed to load roles.')
  })

  test('editing a role prefills the name, description, and permission checkboxes from /api/roles/{id}', async ({ page, context, baseURL }) => {
    await loginAsAdmin(page, context, baseURL!)
    await mockRolesAndModules(page)

    await page.goto('/settings/role')
    await page.getByTestId('role-row-1-edit').click()

    await expect(page.getByTestId('role-name')).toHaveValue('Recruiter')
    await expect(page.getByTestId('role-description')).toHaveValue('Standard recruiter role')
    await expect(page.getByTestId('role-perm-brands.view')).toBeChecked()
    await expect(page.getByTestId('role-perm-brands.edit')).toBeChecked()
    await expect(page.getByTestId('role-perm-brands.add')).not.toBeChecked()
  })

  test('the module "select all" checkbox toggles all 4 actions for that module', async ({ page, context, baseURL }) => {
    await loginAsAdmin(page, context, baseURL!)
    await mockRolesAndModules(page)

    await page.goto('/settings/role')
    await page.getByTestId('role-row-1-edit').click()
    await expect(page.getByTestId('role-name')).toBeVisible()

    await page.getByTestId('role-perm-companies-all').click()
    await expect(page.getByTestId('role-perm-companies.view')).toBeChecked()
    await expect(page.getByTestId('role-perm-companies.add')).toBeChecked()
    await expect(page.getByTestId('role-perm-companies.edit')).toBeChecked()
    await expect(page.getByTestId('role-perm-companies.delete')).toBeChecked()
  })

  test('saving a role sends the full modules payload to /api/roles/{id}/sync, then closes the panel', async ({ page, context, baseURL }) => {
    await loginAsAdmin(page, context, baseURL!)
    await mockRolesAndModules(page)

    let syncBody: any = null
    await page.route('**/api/roles/1/sync', (route) => {
      syncBody = route.request().postDataJSON()
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
    })

    await page.goto('/settings/role')
    await page.getByTestId('role-row-1-edit').click()
    await expect(page.getByTestId('role-name')).toBeVisible()

    await page.getByTestId('role-perm-users-all').click()
    await page.getByTestId('role-save').click()

    await expect(page.getByTestId('role-name')).toHaveCount(0)
    expect(syncBody.modules).toEqual(expect.arrayContaining([
      { module_id: 1, can_view: true, can_create: false, can_edit: true, can_delete: false },
      { module_id: 2, can_view: false, can_create: false, can_edit: false, can_delete: false },
      { module_id: 3, can_view: true, can_create: true, can_edit: true, can_delete: true },
    ]))
  })

  test('the super-admin role renders a "View" button and a fully read-only, Save-less panel with every permission checked and disabled — with no per-role fetch', async ({ page, context, baseURL }) => {
    await loginAsAdmin(page, context, baseURL!)
    await mockRolesAndModules(page)
    let fetchedRole3 = false
    await page.route('**/api/roles/3', (route) => { fetchedRole3 = true; return route.continue() })

    await page.goto('/settings/role')

    await expect(page.getByTestId('role-row-3-edit')).toHaveText('View')
    await page.getByTestId('role-row-3-edit').click()

    await expect(page.getByTestId('role-name')).toBeDisabled()
    await expect(page.getByTestId('role-description')).toBeDisabled()
    await expect(page.getByTestId('role-save')).toHaveCount(0)
    await expect(page.getByTestId('role-cancel')).toHaveText('Close')
    await expect(page.getByTestId('role-perm-brands.view')).toBeChecked()
    await expect(page.getByTestId('role-perm-brands.view')).toBeDisabled()
    expect(fetchedRole3).toBe(false)
  })

  test('shows the server error message and does not add a row when role creation fails', async ({ page, context, baseURL }) => {
    await loginAsAdmin(page, context, baseURL!)
    await mockRolesAndModules(page)
    await page.route('**/api/roles', (route) => {
      if (route.request().method() === 'POST') {
        return route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ message: 'Role name already exists.' }) })
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: ROLES }) })
    })

    await page.goto('/settings/role')
    await page.getByTestId('role-new').click()
    await page.getByTestId('role-name').fill('Recruiter')
    await page.getByTestId('role-save').click()

    await expect(page.getByTestId('role-save-error')).toHaveText('Role name already exists.')
    await expect(page.getByTestId('role-name')).toBeVisible()
  })

  test('creating a new role posts to /api/roles, then syncs permissions, then shows the new row', async ({ page, context, baseURL }) => {
    await loginAsAdmin(page, context, baseURL!)
    await mockRolesAndModules(page)

    await page.route('**/api/roles', (route) => {
      if (route.request().method() === 'POST') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { id: 99 } }) })
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: ROLES }) })
    })
    await page.route('**/api/roles/99/sync', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
    await page.route('**/api/roles/99', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { modules_count: 1 } }) }))

    await page.goto('/settings/role')
    await expect(page.getByTestId('role-row-1')).toBeVisible()

    await page.getByTestId('role-new').click()
    await page.getByTestId('role-name').fill('Junior Recruiter')
    await page.getByTestId('role-description').fill('Entry-level role')
    await page.getByTestId('role-perm-brands.view').click()
    await page.getByTestId('role-save').click()

    await expect(page.getByTestId('role-row-99')).toContainText('Junior Recruiter')
  })

  test('Save is disabled when the role name is blank', async ({ page, context, baseURL }) => {
    await loginAsAdmin(page, context, baseURL!)
    await mockRolesAndModules(page)

    await page.goto('/settings/role')
    await page.getByTestId('role-new').click()

    await expect(page.getByTestId('role-save')).toBeDisabled()
    await page.getByTestId('role-name').fill('X')
    await expect(page.getByTestId('role-save')).toBeEnabled()
  })

  test('Cancel closes the edit panel without saving', async ({ page, context, baseURL }) => {
    await loginAsAdmin(page, context, baseURL!)
    await mockRolesAndModules(page)

    await page.goto('/settings/role')
    await page.getByTestId('role-row-1-edit').click()
    await expect(page.getByTestId('role-name')).toBeVisible()

    await page.getByTestId('role-cancel').click()

    await expect(page.getByTestId('role-name')).toHaveCount(0)
    await expect(page.getByTestId('role-row-1-edit')).toHaveText('Edit')
  })
})
