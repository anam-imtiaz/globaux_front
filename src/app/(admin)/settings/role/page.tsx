'use client'

import { useEffect, useState } from 'react'
import { Plus, ShieldAlert, AlertCircle, Loader2 } from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '@/context/AuthContext'
import { API_BASE } from '@/lib/auth'

// ─── Types ────────────────────────────────────────────────────────────────────

interface RoleListItem {
  id: number
  name: string
  slug: string
  description?: string | null
  is_active?: boolean
  modules_count?: number
}

interface ModuleItem {
  id: number
  name: string
  slug: string
  main_menu: string | null
}

interface ModulePermissions {
  can_view: boolean
  can_create: boolean
  can_edit: boolean
  can_delete: boolean
}

type PermissionsState = Record<number, ModulePermissions>

type PanelMode = 'create' | 'edit'

const EMPTY_PERMS: ModulePermissions = { can_view: false, can_create: false, can_edit: false, can_delete: false }

function isSystemSlug(slug: string | null | undefined) {
  return slug === 'admin' || slug === 'super-admin'
}

function buildDefaultPermissions(modules: ModuleItem[]): PermissionsState {
  const next: PermissionsState = {}
  for (const m of modules) next[m.id] = { ...EMPTY_PERMS }
  return next
}

function buildAllTruePermissions(modules: ModuleItem[]): PermissionsState {
  const next: PermissionsState = {}
  for (const m of modules) next[m.id] = { can_view: true, can_create: true, can_edit: true, can_delete: true }
  return next
}

interface PermGroup {
  key: string
  label: string
  modules: ModuleItem[]
}

function groupModules(modules: ModuleItem[]): PermGroup[] {
  const map = new Map<string, PermGroup>()
  for (const m of modules) {
    const key = m.main_menu ?? `__standalone_${m.id}`
    const label = m.main_menu ?? m.name
    if (!map.has(key)) map.set(key, { key, label, modules: [] })
    map.get(key)!.modules.push(m)
  }
  return Array.from(map.values())
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function RolePage() {
  const { token, isAdmin, isSuperAdmin } = useAuth()
  const canManageRoles = isAdmin || isSuperAdmin

  const [roles, setRoles] = useState<RoleListItem[]>([])
  const [modules, setModules] = useState<ModuleItem[]>([])
  const [rolesLoading, setRolesLoading] = useState(true)
  const [rolesError, setRolesError] = useState<string | null>(null)

  // Panel state
  const [editingRoleId, setEditingRoleId] = useState<number | 'new' | null>(null)
  const [panelMode, setPanelMode] = useState<PanelMode | null>(null)
  const [currentSlug, setCurrentSlug] = useState<string | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [permissions, setPermissions] = useState<PermissionsState>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}

  useEffect(() => {
    if (!canManageRoles) return
    let ignore = false

    async function load() {
      setRolesLoading(true)
      setRolesError(null)
      try {
        const [rolesRes, modulesRes] = await Promise.all([
          fetch(`${API_BASE}/api/roles`, { headers: authHeaders }),
          fetch(`${API_BASE}/api/modules`, { headers: authHeaders }),
        ])
        if (ignore) return

        if (!rolesRes.ok) {
          setRolesError('Failed to load roles.')
          return
        }
        const rolesData = await rolesRes.json().catch(() => ({}))
        const rolesList: RoleListItem[] = Array.isArray(rolesData) ? rolesData : (rolesData.data ?? [])
        setRoles(rolesList)

        if (modulesRes.ok) {
          const modulesData = await modulesRes.json().catch(() => ({}))
          const modulesList: ModuleItem[] = Array.isArray(modulesData) ? modulesData : (modulesData.data ?? [])
          setModules(modulesList)
        }
      } catch {
        if (!ignore) setRolesError('Failed to load roles.')
      } finally {
        if (!ignore) setRolesLoading(false)
      }
    }

    load()
    return () => { ignore = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManageRoles, token])

  function closePanel() {
    setEditingRoleId(null)
    setPanelMode(null)
    setCurrentSlug(null)
    setSaveError(null)
  }

  function openCreate() {
    if (editingRoleId !== null) return
    setSaveError(null)
    setPanelMode('create')
    setEditingRoleId('new')
    setCurrentSlug(null)
    setName('')
    setDescription('')
    setPermissions(buildDefaultPermissions(modules))
    setDetailLoading(false)
  }

  async function openEdit(role: RoleListItem) {
    if (editingRoleId !== null) return
    setSaveError(null)
    setPanelMode('edit')
    setEditingRoleId(role.id)
    setCurrentSlug(role.slug)
    setName(role.name)
    setDescription(role.description ?? '')

    if (role.slug === 'super-admin') {
      // The super-admin role always has every permission — no need to fetch its detail.
      setPermissions(buildAllTruePermissions(modules))
      setDetailLoading(false)
      return
    }

    setDetailLoading(true)
    setPermissions(buildDefaultPermissions(modules))
    try {
      const res = await fetch(`${API_BASE}/api/roles/${role.id}`, { headers: authHeaders })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        const detail = data?.data ?? {}
        if (typeof detail.description === 'string') setDescription(detail.description)
        const detailModules: { slug?: string; role_permissions?: Partial<ModulePermissions> }[] = Array.isArray(detail.modules) ? detail.modules : []
        setPermissions(prev => {
          const next = { ...prev }
          for (const m of detailModules) {
            const mod = modules.find(mm => mm.slug === m.slug)
            if (!mod) continue
            next[mod.id] = {
              can_view: !!m.role_permissions?.can_view,
              can_create: !!m.role_permissions?.can_create,
              can_edit: !!m.role_permissions?.can_edit,
              can_delete: !!m.role_permissions?.can_delete,
            }
          }
          return next
        })
      }
    } catch {
      // Keep defaults on failure — nothing else to do here.
    } finally {
      setDetailLoading(false)
    }
  }

  function toggleRowButton(role: RoleListItem) {
    if (editingRoleId === role.id) {
      closePanel()
    } else {
      openEdit(role)
    }
  }

  function toggleOne(moduleId: number, field: keyof ModulePermissions) {
    setPermissions(prev => ({
      ...prev,
      [moduleId]: { ...(prev[moduleId] ?? EMPTY_PERMS), [field]: !(prev[moduleId]?.[field] ?? false) },
    }))
  }

  function toggleAll(moduleId: number) {
    const current = permissions[moduleId] ?? EMPTY_PERMS
    const allOn = current.can_view && current.can_create && current.can_edit && current.can_delete
    const next = !allOn
    setPermissions(prev => ({
      ...prev,
      [moduleId]: { can_view: next, can_create: next, can_edit: next, can_delete: next },
    }))
  }

  function buildModulesPayload() {
    return modules.map(m => {
      const p = permissions[m.id] ?? EMPTY_PERMS
      return {
        module_id: m.id,
        can_view: p.can_view,
        can_create: p.can_create,
        can_edit: p.can_edit,
        can_delete: p.can_delete,
      }
    })
  }

  function countActiveModules() {
    return Object.values(permissions).filter(p => p.can_view || p.can_create || p.can_edit || p.can_delete).length
  }

  async function handleSave() {
    if (!name.trim()) return
    setSaveError(null)
    setSaving(true)
    try {
      if (panelMode === 'create') {
        const createRes = await fetch(`${API_BASE}/api/roles`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({ name, description }),
        })
        const createData = await createRes.json().catch(() => ({}))
        if (!createRes.ok) {
          setSaveError(createData?.message ?? 'Failed to create role.')
          return
        }
        const newId: number = createData?.data?.id ?? createData?.id
        const syncRes = await fetch(`${API_BASE}/api/roles/${newId}/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({ modules: buildModulesPayload() }),
        })
        const syncData = await syncRes.json().catch(() => ({}))
        if (!syncRes.ok) {
          setSaveError(syncData?.message ?? 'Failed to save role.')
          return
        }

        let fresh: Partial<RoleListItem> = {}
        try {
          const detailRes = await fetch(`${API_BASE}/api/roles/${newId}`, { headers: authHeaders })
          if (detailRes.ok) {
            const d = await detailRes.json().catch(() => ({}))
            fresh = d?.data ?? {}
          }
        } catch {
          // ignore — fall back to local values below
        }

        const newRow: RoleListItem = {
          id: newId,
          name,
          slug: fresh.slug ?? '',
          description,
          is_active: fresh.is_active ?? true,
          modules_count: fresh.modules_count ?? countActiveModules(),
        }
        setRoles(prev => [...prev, newRow])
        closePanel()
      } else if (panelMode === 'edit' && typeof editingRoleId === 'number') {
        const id = editingRoleId
        const syncRes = await fetch(`${API_BASE}/api/roles/${id}/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({ modules: buildModulesPayload() }),
        })
        const syncData = await syncRes.json().catch(() => ({}))
        if (!syncRes.ok) {
          setSaveError(syncData?.message ?? 'Failed to save role.')
          return
        }
        setRoles(prev => prev.map(r => (r.id === id ? { ...r, name, description, modules_count: countActiveModules() } : r)))
        closePanel()
      }
    } catch {
      setSaveError('Failed to save role.')
    } finally {
      setSaving(false)
    }
  }

  if (!canManageRoles) {
    return (
      <div className="p-6">
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200/60 bg-white shadow-sm py-16">
          <div className="w-12 h-12 rounded-xl bg-red-50 flex items-center justify-center">
            <ShieldAlert size={20} className="text-red-500" />
          </div>
          <h3 className="text-[15px] font-semibold text-slate-800">Access Denied</h3>
          <p className="text-[13px] text-slate-500">You don&apos;t have permission to manage roles.</p>
        </div>
      </div>
    )
  }

  const isReadOnly = panelMode === 'edit' && currentSlug === 'super-admin'
  const nameLocked = isReadOnly || (panelMode === 'edit' && isSystemSlug(currentSlug))
  const panelOpen = editingRoleId !== null

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Roles &amp; Permissions</h2>
          <p className="text-[13px] text-slate-500 mt-0.5">Manage access levels and what each role can do</p>
        </div>
        <button
          data-testid="role-new"
          onClick={openCreate}
          disabled={panelOpen}
          className="flex items-center gap-1.5 px-3.5 h-9 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold rounded-lg shadow-sm shadow-blue-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Plus size={14} />
          New Role
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm overflow-hidden">
        {rolesLoading ? (
          <div className="flex items-center justify-center py-14">
            <Loader2 size={18} className="text-slate-400 animate-spin" />
          </div>
        ) : rolesError ? (
          <div data-testid="role-list-error" className="flex items-center gap-2.5 px-5 py-6 text-[13px] text-red-700">
            <AlertCircle size={15} className="text-red-500 shrink-0" />
            {rolesError}
          </div>
        ) : roles.length === 0 ? (
          <div data-testid="role-list-empty" className="text-center text-[13px] text-slate-500 py-14">
            No roles found.
          </div>
        ) : (
          roles.map((role, i) => {
            const isOpenRow = editingRoleId === role.id
            const isSuperAdminRole = role.slug === 'super-admin'
            const label = isOpenRow ? 'Cancel' : (isSuperAdminRole ? 'View' : 'Edit')
            const rowDisabled = panelOpen && !isOpenRow

            return (
              <div key={role.id}>
                <div
                  data-testid={`role-row-${role.id}`}
                  className={clsx(
                    'flex items-center gap-4 px-5 py-4 transition-colors',
                    i > 0 && 'border-t border-slate-100',
                    isOpenRow ? 'bg-slate-50/80' : 'hover:bg-slate-50/40'
                  )}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-slate-800 truncate">{role.name}</span>
                      {isSystemSlug(role.slug) && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 ring-1 ring-slate-200 shrink-0">
                          System
                        </span>
                      )}
                    </div>
                    {role.description && (
                      <p className="text-[12px] text-slate-500 mt-0.5 truncate">{role.description}</p>
                    )}
                  </div>

                  <div className="hidden sm:block text-right shrink-0">
                    <p className="text-[12px] font-semibold text-slate-700">{role.modules_count ?? 0}</p>
                    <p className="text-[11px] text-slate-400">modules</p>
                  </div>

                  <div className="shrink-0">
                    <button
                      data-testid={`role-row-${role.id}-edit`}
                      onClick={() => toggleRowButton(role)}
                      disabled={rowDisabled}
                      className={clsx(
                        'px-3 h-7 text-[12px] font-medium rounded-lg border transition-all',
                        'disabled:opacity-40 disabled:cursor-not-allowed',
                        isOpenRow
                          ? 'border-slate-300 text-slate-600 hover:bg-slate-100'
                          : 'border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-700 hover:bg-blue-50'
                      )}
                    >
                      {label}
                    </button>
                  </div>
                </div>

                {isOpenRow && (
                  <RolePanel
                    isReadOnly={isReadOnly}
                    nameLocked={nameLocked}
                    detailLoading={detailLoading}
                    name={name}
                    description={description}
                    onNameChange={setName}
                    onDescriptionChange={setDescription}
                    modules={modules}
                    permissions={permissions}
                    onToggleOne={toggleOne}
                    onToggleAll={toggleAll}
                    saving={saving}
                    saveError={saveError}
                    onSave={handleSave}
                    onCancel={closePanel}
                    mode="edit"
                  />
                )}
              </div>
            )
          })
        )}

        {editingRoleId === 'new' && (
          <div className="border-t border-slate-100">
            <RolePanel
              isReadOnly={false}
              nameLocked={false}
              detailLoading={false}
              name={name}
              description={description}
              onNameChange={setName}
              onDescriptionChange={setDescription}
              modules={modules}
              permissions={permissions}
              onToggleOne={toggleOne}
              onToggleAll={toggleAll}
              saving={saving}
              saveError={saveError}
              onSave={handleSave}
              onCancel={closePanel}
              mode="create"
            />
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Role panel (edit or create) ─────────────────────────────────────────────

function RolePanel({
  isReadOnly,
  nameLocked,
  detailLoading,
  name,
  description,
  onNameChange,
  onDescriptionChange,
  modules,
  permissions,
  onToggleOne,
  onToggleAll,
  saving,
  saveError,
  onSave,
  onCancel,
  mode,
}: {
  isReadOnly: boolean
  nameLocked: boolean
  detailLoading: boolean
  name: string
  description: string
  onNameChange: (v: string) => void
  onDescriptionChange: (v: string) => void
  modules: ModuleItem[]
  permissions: PermissionsState
  onToggleOne: (moduleId: number, field: keyof ModulePermissions) => void
  onToggleAll: (moduleId: number) => void
  saving: boolean
  saveError: string | null
  onSave: () => void
  onCancel: () => void
  mode: PanelMode
}) {
  const groups = groupModules(modules)
  const disabledFields = isReadOnly || saving

  return (
    <div className="border-t border-slate-200 bg-slate-50/60 px-5 py-5">
      <div className="flex items-center justify-end mb-3">
        <button
          data-testid="role-cancel"
          onClick={onCancel}
          disabled={saving}
          className="px-4 h-9 text-[13px] font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-100 transition-all disabled:opacity-60"
        >
          {isReadOnly ? 'Close' : 'Cancel'}
        </button>
      </div>

      {detailLoading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 size={16} className="text-slate-400 animate-spin" />
        </div>
      ) : (
        <>
          {saveError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 mb-4">
              <AlertCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
              <p data-testid="role-save-error" className="text-[13px] text-red-700 leading-snug">{saveError}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                Role Name
              </label>
              <input
                data-testid="role-name"
                type="text"
                value={name}
                onChange={e => onNameChange(e.target.value)}
                disabled={nameLocked}
                placeholder="e.g. Senior Recruiter"
                className="w-full px-3 h-9 text-[13px] border border-slate-200 rounded-lg bg-white focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                Description
              </label>
              <textarea
                data-testid="role-description"
                value={description}
                onChange={e => onDescriptionChange(e.target.value)}
                disabled={isReadOnly}
                placeholder="Short description"
                rows={1}
                className="w-full px-3 py-1.5 text-[13px] border border-slate-200 rounded-lg bg-white focus:bg-white focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:opacity-60 disabled:cursor-not-allowed transition-all resize-none"
              />
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Permissions</p>
            <div className="space-y-3">
              {groups.map(group => (
                <div key={group.key} className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <p className="text-[12px] font-semibold text-slate-700 mb-2">{group.label}</p>
                  <div className="space-y-2">
                    {group.modules.map(mod => {
                      const p = permissions[mod.id] ?? EMPTY_PERMS
                      const allOn = p.can_view && p.can_create && p.can_edit && p.can_delete
                      return (
                        <div key={mod.id} className="flex items-center gap-4 flex-wrap">
                          <span className="text-[12px] text-slate-600 w-28 shrink-0">{mod.name}</span>
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <input
                              type="checkbox"
                              data-testid={`role-perm-${mod.slug}-all`}
                              checked={allOn}
                              disabled={disabledFields}
                              onChange={() => onToggleAll(mod.id)}
                            />
                            All
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <input
                              type="checkbox"
                              data-testid={`role-perm-${mod.slug}.view`}
                              checked={p.can_view}
                              disabled={disabledFields}
                              onChange={() => onToggleOne(mod.id, 'can_view')}
                            />
                            View
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <input
                              type="checkbox"
                              data-testid={`role-perm-${mod.slug}.add`}
                              checked={p.can_create}
                              disabled={disabledFields}
                              onChange={() => onToggleOne(mod.id, 'can_create')}
                            />
                            Add
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <input
                              type="checkbox"
                              data-testid={`role-perm-${mod.slug}.edit`}
                              checked={p.can_edit}
                              disabled={disabledFields}
                              onChange={() => onToggleOne(mod.id, 'can_edit')}
                            />
                            Edit
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <input
                              type="checkbox"
                              data-testid={`role-perm-${mod.slug}.delete`}
                              checked={p.can_delete}
                              disabled={disabledFields}
                              onChange={() => onToggleOne(mod.id, 'can_delete')}
                            />
                            Delete
                          </label>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {!isReadOnly && (
            <div className="flex items-center justify-end gap-2 mt-5">
              <button
                data-testid="role-save"
                onClick={onSave}
                disabled={saving || !name.trim()}
                className="flex items-center gap-1.5 px-4 h-9 bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold rounded-lg shadow-sm shadow-blue-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Saving…' : (mode === 'create' ? 'Create Role' : 'Save Changes')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
