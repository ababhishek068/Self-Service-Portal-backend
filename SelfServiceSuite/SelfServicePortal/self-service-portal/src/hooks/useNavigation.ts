import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchPaymentControlAccess } from '@/api/endpoints/paymentVoucher'
import { navPathHidden, navigationMenu, type NavItem } from '@/config/navigation'
import { hasAnyRole, type PortalRole } from '@/config/roles'
import { useAuth } from '@/hooks/useAuth'
import { usePortalModules } from '@/hooks/usePortalModules'

const UNDER_CONSTRUCTION_MESSAGE =
  'This module is listed for UAT and will be enabled in a later release. Coming soon.'

/**
 * Filter the static navigation menu down to the items the current user's roles
 * allow and the ESSP administrator has left switched on. An item without a
 * `roles` constraint is visible to everyone; an item with one is shown only when
 * the user holds at least one of those roles. Groups that end up empty are dropped.
 */
function filterMenu(
  items: NavItem[],
  userRoles: PortalRole[],
  isPathEnabled: (path: string) => boolean,
  canViewExecDesk: boolean,
): NavItem[] {
  return items
    .filter((item) => !navPathHidden(item.path))
    .filter((item) => item.path !== '/finance/coo-payment-approvals' || canViewExecDesk)
    .filter((item) => !item.roles || hasAnyRole(userRoles, item.roles))
    .filter((item) => !item.path || isPathEnabled(item.path))
    .map((item) =>
      item.children
        ? { ...item, children: filterMenu(item.children, userRoles, isPathEnabled, canViewExecDesk) }
        : item,
    )
    .filter((item) => !item.children || item.children.length > 0)
}

export function useNavigation() {
  const { employee } = useAuth()
  const { isPathEnabled } = usePortalModules()
  const userRoles = useMemo<PortalRole[]>(() => employee?.roles ?? [], [employee?.roles])
  const accessQuery = useQuery({
    queryKey: ['paymentControlAccess'],
    queryFn: fetchPaymentControlAccess,
    enabled: Boolean(employee),
    staleTime: 60_000,
    retry: false,
  })
  const canViewExecDesk = Boolean(
    accessQuery.data?.canActAsCoo ||
      accessQuery.data?.canActAsCeo ||
      accessQuery.data?.canPreparePv ||
      accessQuery.data?.isFad,
  )

  return useMemo(
    () => filterMenu(navigationMenu, userRoles, isPathEnabled, canViewExecDesk),
    [userRoles, isPathEnabled, canViewExecDesk],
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
