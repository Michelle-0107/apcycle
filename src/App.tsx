import { lazy, Suspense, useState, useEffect } from 'react'
import { api } from './services'

import { Workspace } from './state/AppContext'
import type { Account, AuthView } from './types'
import { AuthLayout } from './features/auth/AuthLayout'
import { Login } from './features/auth/Login'
import { StaffActivateAccount } from './features/auth/StaffActivateAccount'
import { Register } from './features/auth/Register'
import { Recovery } from './features/auth/Recovery'
import { PublicPages, type PublicView } from './features/public/PublicPages'
import type { PublicBooth } from './features/public/booths'
import { Loading, Failure } from './shared/components/EmptyErrorLoading'
const Campus = lazy(() =>
  import('./roles/campus-user/CampusUserApp').then((m) => ({ default: m.CampusUserApp })),
)
const Collector = lazy(() =>
  import('./roles/collector/CollectorApp').then((m) => ({ default: m.CollectorApp })),
)
const Tech = lazy(() =>
  import('./roles/technician/TechnicianApp').then((m) => ({ default: m.TechnicianApp })),
)
const Admin = lazy(() => import('./roles/admin/AdminApp').then((m) => ({ default: m.AdminApp })))
export default function App() {
  const [publicView, setPublic] = useState<PublicView | null>('landing'),
    [booth, select] = useState<PublicBooth | null>(null),
    [view, set] = useState<AuthView>('login')
  const [me, session] = useState<Account | null>(),
    [error, fail] = useState('')
  function load() {
    fail('')
    api.auth
      .session()
      .then(session)
      .catch((e) => fail(e.message))
  }
  useEffect(load, [])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [view, publicView, me])
  const home = () => {
    setPublic('landing')
    set('login')
  }
  const auth = (v: AuthView) => {
    setPublic(null)
    set(v)
  }
  const onSession = (a: Account | null) => {
    session(a)
    if (!a) home()
  }
  if (error) return <Failure message={error} retry={load} />
  if (me === undefined) return <Loading />
  if (me) {
    const RoleApp =
      me.role === 'ADMIN'
        ? Admin
        : me.role === 'TECHNICIAN'
          ? Tech
          : me.role === 'COLLECTOR'
            ? Collector
            : Campus
    return (
      <Suspense fallback={<Loading />}>
        <Workspace key={me.id} onSession={onSession}>
          <RoleApp />
        </Workspace>
      </Suspense>
    )
  }
  if (publicView)
    return (
      <PublicPages
        view={publicView}
        booth={booth}
        onHome={home}
        onLogin={() => auth('login')}
        onCreateAccount={() => auth('register')}
        onScanner={() => setPublic(booth ? 'ticket' : 'scanner')}
        onJoin={(b) => {
          select(b)
          setPublic('ticket')
        }}
        onLeave={() => {
          select(null)
          home()
        }}
      />
    )
  return (
    <AuthLayout view={view} onHome={home}>
      {view === 'login' ? (
        <Login onNavigate={set} onLogin={session} />
      ) : view === 'register' ? (
        <Register onNavigate={set} onLogin={session} />
      ) : view === 'activate' ? (
        <StaffActivateAccount onLogin={session} back={() => set('login')} />
      ) : (
        <Recovery view={view} onNavigate={set} />
      )}
    </AuthLayout>
  )
}
