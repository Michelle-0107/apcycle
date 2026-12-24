import { lazy, Suspense, useState, useEffect } from 'react'
import { api } from './services'

import { Workspace } from './state/AppContext'
import type { Account, AuthView } from './types'
import { AuthLayout } from './features/auth/AuthLayout'
import { Login } from './features/auth/Login'
import { StaffActivateAccount } from './features/auth/StaffActivateAccount'
import { Register } from './features/auth/Register'
import { VerifyEmail } from './features/auth/VerifyEmail'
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
    [view, set] = useState<AuthView>('login'),
    [authLink, setAuthLink] = useState<{ email?: string; token?: string }>({})
  const [me, session] = useState<Account | null>(),
    [error, fail] = useState('')
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const path = window.location.pathname.replace(/\/+$/, '')
    const rawView = (params.get('view') ?? params.get('action') ?? '').toLowerCase()
    const email = params.get('email') ?? undefined
    const token = params.get('token') ?? params.get('code') ?? undefined
    const isVerify =
      rawView === 'verify-email' || rawView === 'verify' || path === '/verify-email'
    const isActivate =
      rawView === 'activate' || rawView === 'invite' || path === '/activate'
    const isReset =
      rawView === 'reset' || rawView === 'reset-password' || path === '/reset-password'
    if (isVerify) {
      setAuthLink({ email, token })
      setPublic(null)
      set('verify-email')
    } else if (isActivate) {
      setAuthLink({ email, token })
      setPublic(null)
      set('activate')
    } else if (isReset) {
      setAuthLink({ email, token })
      setPublic(null)
      set('forgot')
    }
  }, [])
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
    if (me.status === 'BANNED') {
      return (
        <div className="apcycle-app min-h-dvh bg-[#F2F4F5] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm space-y-4">
            <h1 className="m-0 text-xl font-extrabold text-[#B91C1C]">Account Permanently Banned</h1>
            <p className="m-0 text-sm text-slate-600 leading-relaxed">
              Your APCycle campus account ({me.accountCode}) has been permanently banned due to
              policy violations or reaching 5 strikes. Access to all APCycle services is blocked.
            </p>
            <button
              type="button"
              onClick={() => {
                void api.auth.logout().finally(() => onSession(null))
              }}
              className="h-10 px-5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
            >
              Return to Home
            </button>
          </div>
        </div>
      )
    }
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
      ) : view === 'verify-email' ? (
        <VerifyEmail
          initialEmail={authLink.email}
          initialToken={authLink.token}
          onLogin={session}
          back={() => set('login')}
        />
      ) : view === 'activate' ? (
        <StaffActivateAccount
          initialEmail={authLink.email}
          initialToken={authLink.token}
          onLogin={session}
          back={() => set('login')}
        />
      ) : (
        <Recovery view={view} onNavigate={set} />
      )}
    </AuthLayout>
  )
}
