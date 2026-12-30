import { lazy, Suspense, useState, useEffect, useRef } from 'react'
import { api, mockMode } from './services'
import { HybridModeSwitch } from './shared/components/HybridModeSwitch'

import { Workspace } from './state/AppContext'
import type { Account, AuthView } from './types'
import { AuthLayout } from './features/auth/AuthLayout'
import { AuthFormSkeleton } from './features/auth/AuthFormSkeleton'
import { Login } from './features/auth/Login'
import { StaffActivateAccount } from './features/auth/StaffActivateAccount'
import { Register } from './features/auth/Register'
import { VerifyEmail } from './features/auth/VerifyEmail'
import { Recovery } from './features/auth/Recovery'
import { useGuestTicket } from './features/public/GuestQueueTicket'
import { LiveQueueBanner } from './shared/components/LiveQueueBanner'
import { PublicPages, type PublicView } from './features/public/PublicPages'
import { booths, type PublicBooth } from './features/public/booths'
import { Failure } from './shared/components/EmptyErrorLoading'
import { AppShellSkeleton } from './shared/components/skeletons'
import { getUrlPathname, readUrlParam, updateUrlParams } from './lib/urlState'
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
function parseLocationState(): {
  publicView: PublicView | null
  view: AuthView
  booth: PublicBooth | null
  authLink: { email?: string; token?: string }
} {
  const path = getUrlPathname().toLowerCase()
  const rawView = (readUrlParam('view') ?? readUrlParam('action') ?? '').toLowerCase()
  const email = readUrlParam('email') ?? undefined
  const token = readUrlParam('token') ?? readUrlParam('code') ?? undefined

  if (rawView === 'verify-email' || rawView === 'verify' || path === '/verify-email' || path === '/verify') {
    return { publicView: null, view: 'verify-email', booth: null, authLink: { email, token } }
  }
  if (rawView === 'activate' || rawView === 'invite' || path === '/activate' || path === '/invite') {
    return { publicView: null, view: 'activate', booth: null, authLink: { email, token } }
  }
  if (rawView === 'reset' || rawView === 'reset-password' || path === '/reset-password' || path === '/reset') {
    return { publicView: null, view: 'reset', booth: null, authLink: { email, token } }
  }
  if (
    rawView === 'login' ||
    rawView === 'register' ||
    rawView === 'forgot' ||
    rawView === 'inbox' ||
    rawView === 'reset-success'
  ) {
    return { publicView: null, view: rawView, booth: null, authLink: { email, token } }
  }
  if (rawView === 'scanner') {
    return { publicView: 'scanner', view: 'login', booth: null, authLink: {} }
  }
  if (rawView === 'ticket') {
    return { publicView: 'ticket', view: 'login', booth: booths[0], authLink: {} }
  }
  return { publicView: 'landing', view: 'login', booth: null, authLink: {} }
}

export default function App() {
  const [me, session] = useState<Account | null>()
  const [error, fail] = useState('')
  const request = useRef(0)
  const liveHybrid = import.meta.env.VITE_DATA_MODE === 'hybrid' && !mockMode
  function load() {
    const id = ++request.current
    fail('')
    if (liveHybrid) session(undefined)
    api.auth.session().then((account) => {
      if (id === request.current) session(account)
    }).catch((e) => {
      if (id !== request.current) return
      if (liveHybrid) {
        session(null)
        if (e.status === 401 || e.status === 403) return
      }
      fail(e.message || 'Session unavailable')
    })
  }
  useEffect(load, [])
  return (
    <>
      {import.meta.env.VITE_DATA_MODE === 'hybrid' && (
        <HybridModeSwitch
          account={mockMode && me && me.status !== 'BANNED' ? me : undefined}
          onScenarioChange={load}
          retry={liveHybrid && error ? load : undefined}
        />
      )}
      {error && !liveHybrid ? <Failure message={error} retry={load} /> : (
        <AppViews me={me} session={(account) => {
          if (import.meta.env.VITE_DATA_MODE === 'hybrid') request.current++
          fail('')
          session(account)
        }} sessionFailed={!!error} />
      )}
    </>
  )
}

function AppViews({ me, session, sessionFailed }: {
  me: Account | null | undefined
  session: (account: Account | null) => void
  sessionFailed: boolean
}) {
  const [initial] = useState(parseLocationState)
  const [publicView, setPublic] = useState<PublicView | null>(initial.publicView),
    [booth, select] = useState<PublicBooth | null>(initial.booth),
    [view, set] = useState<AuthView>(initial.view),
    [authLink, setAuthLink] = useState<{ email?: string; token?: string }>(initial.authLink)
  const observation = useGuestTicket(me === null && !sessionFailed)
  useEffect(() => {
    const sync = () => {
      const next = parseLocationState()
      setPublic(next.publicView)
      set(next.view)
      select(next.booth)
      setAuthLink(next.authLink)
    }
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [view, publicView, me])
  const challenge = ['verify-email','reset','activate'].includes(view)
  const home = () => {
    setAuthLink({})
    setPublic('landing')
    set('login')
    updateUrlParams({ view: null, action: null, page: null, email: null, token: null, code: null }, challenge ? 'replace' : 'push')
  }
  const auth = (v: AuthView) => {
    setPublic(null)
    set(v)
    setAuthLink({})
    updateUrlParams({ view: v, action: null, page: null, email: null, token: null, code: null }, challenge ? 'replace' : 'push')
  }
  const navigatePublic = (v: PublicView) => {
    setPublic(v)
    updateUrlParams({ view: v === 'landing' ? null : v, action: null, page: null })
  }
  const handleLogin = (a: Account) => {
    session(a)
    setAuthLink({})
    updateUrlParams({ view: null, action: null, page: null, email: null, token: null, code: null }, 'replace')
  }
  const onSession = (a: Account | null) => {
    if (a && me && a.id !== me.id) {
      updateUrlParams({ view: null, action: null, page: null, email: null, token: null, code: null }, 'replace')
    }
    session(a)
    if (!a) home()
  }
  if (me === undefined) {
    if (readUrlParam('page')) {
      return <AppShellSkeleton label="Loading workspace…" />
    }
    if (!publicView) {
      return (
        <AuthLayout view={view} onHome={home}>
          <AuthFormSkeleton variant={view} showDemoAccess={import.meta.env.VITE_DATA_MODE !== 'hybrid' || mockMode} />
        </AuthLayout>
      )
    }
    return (
      <PublicPages
        observation={observation}
        view={publicView}
        booth={booth}
        loading
        onHome={home}
        onLogin={() => auth('login')}
        onCreateAccount={() => auth('register')}
        onScanner={() => navigatePublic('scanner')}
        onJoin={(b) => {
          select(b)
          navigatePublic('ticket')
        }}
        onLeave={() => {
          select(null)
          home()
        }}
      />
    )
  }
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
      <Suspense
        fallback={
          <AppShellSkeleton
            variant={me.role === 'ADMIN' ? 'admin' : 'default'}
            label="Loading workspace…"
          />
        }
      >
        <Workspace key={me.id} onSession={onSession}>
          <RoleApp />
        </Workspace>
      </Suspense>
    )
  }
  if (publicView)
    return (
      <PublicPages
        observation={observation}
        view={publicView}
        booth={booth}
        onHome={home}
        onLogin={() => auth('login')}
        onCreateAccount={() => auth('register')}
        onScanner={() => navigatePublic('scanner')}
        onJoin={(b) => {
          select(b)
          navigatePublic('ticket')
        }}
        onLeave={() => {
          select(null)
          home()
        }}
      />
    )
  return (
    <AuthLayout view={view} onHome={home}>
      <LiveQueueBanner ticket={observation.ticket} roleLabel="guest" onOpenQueue={() => {
        select(booths[0])
        setAuthLink({})
        setPublic('ticket')
        updateUrlParams({view: 'ticket', action: null, page: null, email: null, token: null, code: null}, challenge ? 'replace' : 'push')
      }} />
      {view === 'login' ? (
        <Login onNavigate={auth} onLogin={handleLogin} />
      ) : view === 'register' ? (
        <Register onNavigate={auth} onLogin={handleLogin} />
      ) : view === 'verify-email' ? (
        <VerifyEmail
          initialEmail={authLink.email}
          initialToken={authLink.token}
          onLogin={handleLogin}
          back={() => auth('login')}
        />
      ) : view === 'activate' ? (
        <StaffActivateAccount
          initialEmail={authLink.email}
          initialToken={authLink.token}
          onLogin={handleLogin}
          back={() => auth('login')}
        />
      ) : (
        <Recovery
          view={view}
          initialEmail={authLink.email}
          initialToken={authLink.token}
          onNavigate={auth}
        />
      )}
    </AuthLayout>
  )
}
