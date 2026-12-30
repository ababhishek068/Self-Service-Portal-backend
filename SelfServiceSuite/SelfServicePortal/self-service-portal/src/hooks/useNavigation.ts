import { useMemo } from 'react'
import { navigationMenu, type NavItem } from '@/config/navigation'
import { hasAnyRole, type PortalRole } from '@/config/roles'
import { useAuth } from '@/hooks/useAuth'
import { usePortalModules } from '@/hooks/usePortalModules'

const UNDER_CONSTRUCTION_MESSAGE = '🚧 Feature under construction — coming soon!'

/**
 * Filter the static navigation menu down to the items the current user's roles
 * allow and the SSP administrator has left enabled. An item without a `roles`
 * constraint is visible to everyone; groups that end up empty are dropped.
 */
function filterMenu(
  items: NavItem[],
  userRoles: PortalRole[],
  isPathEnabled: (path: string) => boolean,
): NavItem[] {
  return items
    .filter((item) => !item.roles || hasAnyRole(userRoles, item.roles))
    .filter((item) => !item.path || isPathEnabled(item.path))
    .map((item) =>
      item.children
        ? { ...item, children: filterMenu(item.children, userRoles, isPathEnabled) }
        : item,
    )
    .filter((item) => !item.children || item.children.length > 0)
}

export function useNavigation() {
  const { employee } = useAuth()
  const { isPathEnabled } = usePortalModules()
  const userRoles = useMemo<PortalRole[]>(() => employee?.roles ?? [], [employee?.roles])

  return useMemo(
    () => filterMenu(navigationMenu, userRoles, isPathEnabled),
    [userRoles, isPathEnabled],
  )
}

/**
 * Click handler factory for nav links flagged as `underConstruction`.
 * Shows a notice instead of routing — matches the inline `alert(...)`
 * handlers used in the reference ESS sidebar.
 */
export function handleUnderConstructionClick(event: { preventDefault: () => void }) {
  event.preventDefault()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('portal:toast', {
        detail: { tone: 'info', title: 'Coming soon', description: UNDER_CONSTRUCTION_MESSAGE },
      }),
    )
  }
}
