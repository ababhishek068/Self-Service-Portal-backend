import { useEffect, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchPortalModules, type PortalModulesResponse } from '@/api/endpoints/portalModules'
import { featuresForPath, PORTAL_MODULES_CHANGED_EVENT } from '@/config/portalModules'
import { useAuth } from '@/hooks/useAuth'

export const PORTAL_MODULES_QUERY_KEY = ['portal-modules'] as const

const STORAGE_KEY = 'ssp.portalModules'
const DEFAULT_REFRESH_SECONDS = 30

function readCachedModules(): PortalModulesResponse | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as PortalModulesResponse) : undefined
  } catch {
    return undefined
  }
}

export function cachePortalModules(data: PortalModulesResponse) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    /* ignore storage failures */
  }
}

async function loadPortalModules() {
  const data = await fetchPortalModules()
  cachePortalModules(data)
  return data
}

/**
 * Current module visibility for the signed-in user. Re-read on an interval and
 * on window focus so an admin's change reaches open sessions without a reload.
 * Until the first response arrives everything counts as enabled; the backend
 * still refuses calls into disabled modules.
 */
export function usePortalModules() {
  const { isAuthenticated } = useAuth()
  const query = useQuery({
    queryKey: PORTAL_MODULES_QUERY_KEY,
    queryFn: loadPortalModules,
    enabled: isAuthenticated,
    initialData: readCachedModules,
    initialDataUpdatedAt: 0,
    staleTime: 10_000,
    gcTime: 10 * 60_000,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: (current) =>
      (current.state.data?.refreshSeconds ?? DEFAULT_REFRESH_SECONDS) * 1000,
  })

  return useMemo(() => {
    const data = query.data
    const effective = new Map<string, boolean>()
    const labels = new Map<string, string>()
    const reasons = new Map<string, 'disabled' | 'jobTitle'>()
    for (const module of data?.modules ?? []) {
      labels.set(module.key, module.label)
      for (const feature of module.features) {
        effective.set(feature.key, feature.effectiveEnabled)
        labels.set(feature.key, feature.label)
        if (!feature.effectiveEnabled && feature.unavailableReason) reasons.set(feature.key, feature.unavailableReason)
      }
    }
    const isFeatureEnabled = (key: string) => effective.get(key) ?? true
    const isPathEnabled = (path: string) => {
      const features = featuresForPath(path)
      return !features || features.some(isFeatureEnabled)
    }
    /** Why `path` is closed for this user, or null when the path is open. */
    const blockedFeature = (path: string) => {
      const features = featuresForPath(path)
      if (!features || features.some(isFeatureEnabled)) return null
      const key = features[0]!
      return {
        label: labels.get(key) ?? 'This module',
        reason: reasons.get(key) ?? 'disabled',
      }
    }
    return { data, isFetching: query.isFetching, isFeatureEnabled, isPathEnabled, blockedFeature }
  }, [query.data, query.isFetching])
}

/** Re-read module state as soon as the backend reports a disabled module. */
export function usePortalModulesChangedListener() {
  const queryClient = useQueryClient()
  useEffect(() => {
    const handler = () => {
      void queryClient.invalidateQueries({ queryKey: PORTAL_MODULES_QUERY_KEY })
    }
    window.addEventListener(PORTAL_MODULES_CHANGED_EVENT, handler)
    return () => window.removeEventListener(PORTAL_MODULES_CHANGED_EVENT, handler)
  }, [queryClient])
}
