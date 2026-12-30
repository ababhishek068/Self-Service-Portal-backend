import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { AmbientLayer } from '@/components/layout/AmbientLayer'
import { Footer } from '@/components/layout/Footer'
import { ModuleGate } from '@/components/shared/ModuleGate'

export function MainContent() {
  const location = useLocation()
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }, [location.pathname])

  return (
    <div className="portal-main-bg relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <AmbientLayer />
      <div ref={scrollRef} className="portal-scrollbar-light relative z-10 min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div key={location.pathname} className="animate-page-in">
          <ModuleGate>
            <Outlet />
          </ModuleGate>
        </div>
      </div>
      {/* Global "Powered by" credit — shown on every authenticated screen. */}
      <Footer />
    </div>
  )
}
