import type { ReactNode } from 'react'
import { PowerOff } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { PageWrapper } from '@/components/layout/PageWrapper'
import { Button } from '@/components/ui/button'
import { usePortalModules, usePortalModulesChangedListener } from '@/hooks/usePortalModules'

/**
 * Replaces the current page with a notice when the ESSP administrator has
 * switched its module off. Covers deep links and pages left open while the
 * change is made, not just the hidden menu entry.
 */
export function ModuleGate({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { blockedFeature } = usePortalModules()
  usePortalModulesChangedListener()

  const blocked = blockedFeature(location.pathname)
  if (!blocked) return <>{children}</>

  return (
    <PageWrapper title="Module unavailable" description={`${blocked.label} is currently turned off.`}>
      <div className="portal-panel mx-auto flex max-w-md flex-col items-center gap-4 p-8 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <PowerOff className="h-6 w-6" />
        </span>
        <div>
          <p className="text-base font-semibold text-slate-900">{blocked.label} is disabled</p>
          <p className="mt-1 text-sm text-slate-600">
            The portal administrator has turned this module off. It will reappear automatically when it is switched
            back on. Contact HR or ICT if you need it urgently.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/">Back to dashboard</Link>
        </Button>
      </div>
    </PageWrapper>
  )
}
