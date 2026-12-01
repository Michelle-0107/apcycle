import { useState, useEffect } from 'react'
import { AppProvider } from './state/AppContext'
import type { Role, AuthView } from './types/index'
import { AuthLayout } from './features/auth/AuthLayout'
import { Login } from './features/auth/Login'
import { Register } from './features/auth/Register'
import { SuccessScreen } from './features/auth/SuccessScreen'
import { Recovery } from './features/auth/Recovery'
import { CampusUserApp } from './roles/campus-user/CampusUserApp'
import { CollectorApp } from './roles/collector/CollectorApp'
import { TechnicianApp } from './roles/technician/TechnicianApp'
import { AdminApp } from './roles/admin/AdminApp'
import { PublicPages, type PublicView } from './features/public/PublicPages'
import type { PublicBooth } from './features/public/booths'

export default function App() {
  const [publicView, setPublicView] = useState<PublicView | null>('landing')
  const [guestBooth, setGuestBooth] = useState<PublicBooth | null>(null)
  const [view, setView] = useState<AuthView>('login')
  const [role, setRole] = useState<Role | null>(null)
  useEffect(() => { window.scrollTo(0, 0) }, [publicView, view, role])
  const home = () => setPublicView('landing')
  const login = () => { setView('login'); setPublicView(null) }
  if (!role && publicView) return <PublicPages view={publicView} booth={guestBooth} onHome={home} onLogin={login} onScanner={() => setPublicView(guestBooth ? 'ticket' : 'scanner')} onJoin={b => { setGuestBooth(b); setPublicView('ticket') }} onLeave={() => { setGuestBooth(null); home() }} />
  if (role === 'Campus User') return <AppProvider><CampusUserApp onSignOut={() => { setRole(null); setView('login'); setPublicView('landing') }} /></AppProvider>
  if (role === 'Collector') return <AppProvider><CollectorApp onSignOut={() => { setRole(null); setView('login'); setPublicView('landing') }} /></AppProvider>
  if (role === 'Technician') return <AppProvider><TechnicianApp onSignOut={() => { setRole(null); setView('login'); setPublicView('landing') }} /></AppProvider>
  if (role === 'Admin') return <AppProvider><AdminApp onSignOut={() => { setRole(null); setView('login'); setPublicView('landing') }} /></AppProvider>
  return (
    <AuthLayout view={view} onHome={home}>
      {view === 'login' && <Login onNavigate={setView} onLogin={setRole} />}
      {view === 'register' && <Register onNavigate={setView} />}
      {view === 'register-success' && <SuccessScreen onDashboard={() => setRole('Campus User')} />}
      {['forgot', 'inbox', 'reset', 'reset-success'].includes(view) && <Recovery view={view} onNavigate={setView} />}
    </AuthLayout>
  )
}
