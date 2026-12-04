import { lazy, Suspense, useState, useEffect } from 'react'
import { AppProvider } from './state/AppContext'
import type { Role, AuthView } from './types'
import { AuthLayout } from './features/auth/AuthLayout'
import { Login } from './features/auth/Login'
import { Register } from './features/auth/Register'
import { SuccessScreen } from './features/auth/SuccessScreen'
import { Recovery } from './features/auth/Recovery'
import { PublicPages, type PublicView } from './features/public/PublicPages'
import type { PublicBooth } from './features/public/booths'

const CampusUserApp = lazy(() =>
  import('./roles/campus-user/CampusUserApp').then(({ CampusUserApp }) => ({ default: CampusUserApp })),
)
const CollectorApp = lazy(() =>
  import('./roles/collector/CollectorApp').then(({ CollectorApp }) => ({ default: CollectorApp })),
)
const TechnicianApp = lazy(() =>
  import('./roles/technician/TechnicianApp').then(({ TechnicianApp }) => ({ default: TechnicianApp })),
)
const AdminApp = lazy(() =>
  import('./roles/admin/AdminApp').then(({ AdminApp }) => ({ default: AdminApp })),
)

export default function App() {
  const [publicView, setPublicView] = useState<PublicView | null>('landing')
  const [guestBooth, setGuestBooth] = useState<PublicBooth | null>(null)
  const [view, setView] = useState<AuthView>('login')
  const [role, setRole] = useState<Role | null>(null)
  useEffect(() => { window.scrollTo(0, 0) }, [publicView, view, role])
  const home = () => setPublicView('landing')
  const login = () => { setView('login'); setPublicView(null) }
  const createAccount = () => { setView('register'); setPublicView(null) }
  if (!role && publicView) return <PublicPages view={publicView} booth={guestBooth} onHome={home} onLogin={login} onCreateAccount={createAccount} onScanner={() => setPublicView(guestBooth ? 'ticket' : 'scanner')} onJoin={b => { setGuestBooth(b); setPublicView('ticket') }} onLeave={() => { setGuestBooth(null); home() }} />
  if (role) {
    const RoleApp = role === 'Campus User' ? CampusUserApp
      : role === 'Collector' ? CollectorApp
      : role === 'Technician' ? TechnicianApp
      : AdminApp
    return (
      <AppProvider>
        <Suspense fallback={<main className="min-h-screen grid place-items-center" role="status">Loading dashboard…</main>}>
          <RoleApp onSignOut={() => { setRole(null); setView('login'); setPublicView('landing') }} />
        </Suspense>
      </AppProvider>
    )
  }
  return (
    <AuthLayout view={view} onHome={home}>
      {view === 'login' && <Login onNavigate={setView} onLogin={setRole} />}
      {view === 'register' && <Register onNavigate={setView} />}
      {view === 'register-success' && <SuccessScreen onDashboard={() => setRole('Campus User')} />}
      {['forgot', 'inbox', 'reset', 'reset-success'].includes(view) && <Recovery view={view} onNavigate={setView} />}
    </AuthLayout>
  )
}
