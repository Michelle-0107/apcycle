import { useState } from 'react'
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
import { Dashboard } from './features/dashboard/RoleDashboard'

export default function App() {
  const [view, setView] = useState<AuthView>('login')
  const [role, setRole] = useState<Role | null>(null)
  if (role === 'Campus User') return <AppProvider><CampusUserApp onSignOut={() => { setRole(null); setView('login') }} /></AppProvider>
  if (role === 'Collector') return <AppProvider><CollectorApp onSignOut={() => { setRole(null); setView('login') }} /></AppProvider>
  if (role === 'Technician') return <AppProvider><TechnicianApp onSignOut={() => { setRole(null); setView('login') }} /></AppProvider>
  if (role === 'Admin') return <AppProvider><AdminApp onSignOut={() => { setRole(null); setView('login') }} /></AppProvider>
  if (role) return <Dashboard role={role} onSignOut={() => { setRole(null); setView('login') }} />
  return (
    <AuthLayout view={view}>
      {view === 'login' && <Login onNavigate={setView} onLogin={setRole} />}
      {view === 'register' && <Register onNavigate={setView} />}
      {view === 'register-success' && <SuccessScreen onDashboard={() => setRole('Campus User')} />}
      {['forgot', 'inbox', 'reset', 'reset-success'].includes(view) && <Recovery view={view} onNavigate={setView} />}
    </AuthLayout>
  )
}
