import { useAuth } from '@/context/AuthContext'

export function usePermission(permission: string): boolean {
  const { hasPermission } = useAuth()
  return hasPermission(permission)
}

export function useModulePermissions(module: string) {
  const { hasPermission } = useAuth()
  return {
    canView:   hasPermission(`${module}.view`),
    canAdd:    hasPermission(`${module}.create`),
    canEdit:   hasPermission(`${module}.edit`),
    canDelete: hasPermission(`${module}.delete`),
  }
}
