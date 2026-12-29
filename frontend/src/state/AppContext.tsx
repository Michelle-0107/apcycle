import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { ApiError } from '@/services/contract'
import { authoritativeNow, nextDashboardDeadline } from '@/lib/authoritativeClock'
import { api, watchQueue, subscribeScope, mockMode } from '@/services'
import { isQueueNotification } from '@/lib/format'
import type { Dashboard, Account } from '@/types'
import { Loading, Failure } from '@/shared/components/EmptyErrorLoading'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
interface WorkspaceState {
  data: Dashboard
  pending: boolean
  unread: number
  run: (job: () => Promise<unknown>, message?: string) => Promise<boolean>
  refresh: () => Promise<void>
  ask: (title: string, detail: string, job: () => Promise<unknown>) => void
  switchUser: (id: string) => void
  signOut: () => void
}
const Context = createContext<WorkspaceState | null>(null)
export const useWorkspace = () => useContext(Context)!
export function useStaffWorkspace() {
  const workspace = useWorkspace()
  const data = workspace.data
  if (!data.settings) throw new Error('An active staff session is required.')
  return { ...workspace, data }
}

export function Workspace({
  children,
  onSession,
}: {
  children: ReactNode
  onSession: (a: Account | null) => void
}) {
  const [data, set] = useState<Dashboard>(),
    [error, fail] = useState(''),
    [pending, busy] = useState(false),
    [toast, tell] = useState(''),
    [dialog, show] = useState<{ title: string; detail: string; job: () => Promise<unknown> }>()
  const lock = useRef(false)
  const [saved, setSaved] = useState(false)
  const [offline, setOffline] = useState(false)
  const waiting = useRef<(() => void) | null>(null)
  const revoked = useRef(false)
  const session = useRef(onSession)
  useEffect(() => { session.current = onSession }, [onSession])
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const queue = useRef(Promise.resolve())
  const refresh = useCallback((onSynced?: () => void) => {
    // A post-write read must start after any older in-flight read.
    const read = queue.current.then(async () => {
      if (revoked.current || !mounted.current) {
        onSynced?.()
        return
      }
      if (typeof onSynced === 'function') waiting.current = onSynced
      try {
        const next = await api.shared.dashboard()
        if (!mounted.current) return
        set(next)
        fail('')
        waiting.current?.()
        waiting.current = null
      } catch (e) {
        // A dashboard read is authorized for every valid session, even payout-only staff.
        // A 403 on a command (e.g. passkey rejection) is not a session revocation.
        if (mounted.current && e instanceof ApiError && (e.status === 401 || e.status === 403)) {
          revoked.current = true
          set(undefined)
          show(undefined)
          waiting.current?.()
          waiting.current = null
          session.current(null)
          return
        }
        fail((e as Error).message)
      }
    })
    queue.current = read
    return read
  }, [])
  useEffect(
    () =>
      watchQueue(
        refresh,
        (e) => fail((e as Error).message),
        subscribeScope({ topic: 'dashboard' }),
        { onStateChange: (connected) => setOffline(!connected) },
      ),
    [refresh],
  )
  useEffect(() => {
    if (mockMode || offline || !data) return
    const now = authoritativeNow()
    const timer = window.setTimeout(() => void refresh(), nextDashboardDeadline(data, now) - now + 30)
    const resume = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', resume)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [data, offline, refresh])
  useEffect(() => {
    const t = setTimeout(() => tell(''), 4200)
    return () => clearTimeout(t)
  }, [toast])
  async function run(job: () => Promise<unknown>, message = 'Saved') {
    if (lock.current || error) return false
    lock.current = true
    busy(true)
    try {
      await job()
      setSaved(true)
      // Keep the submitting draft mounted and locked until a read succeeds.
      await new Promise<void>((resolve) => {
        void refresh(resolve)
      })
      if (revoked.current) return false
      tell(message)
      return true
    } catch (e) {
      // Earlier commands in a multi-command job may already have committed.
      await refresh()
      tell((e as Error).message)
      return false
    } finally {
      setSaved(false)
      lock.current = false
      busy(false)
    }
  }
  const signOut = () => {
    void api.auth
      .logout()
      .then(() => onSession(null))
      .catch((e) => fail(e.message))
  }
  if (error && !data)
    return (
      <>
        <Failure message={error} retry={refresh} />
        <button onClick={signOut}>Sign out</button>
      </>
    )
  if (!data) return <Loading />
  const switchUser = (id: string) => {
    if (lock.current) return
    void api.auth
      .demo({ id })
      .then(onSession)
      .catch((e) => tell(e.message))
  }
  return (
    <Context.Provider
      value={{
        data,
        run,
        refresh,
        pending: pending || Boolean(error),
        unread: data.notifications.filter((n) => !n.read && !isQueueNotification(n)).length,
        ask: (title, detail, job) => show({ title, detail, job }),
        signOut,
        switchUser,
      }}
    >
      {children}
      {error &&
        createPortal(
          <div
            role="alert"
            className="fixed top-3 inset-x-4 z-[9999] bg-amber-100 p-3 text-center text-sm"
          >
            {saved
              ? 'Saved. Refresh failed. Your changes will not be submitted again.'
              : 'Dashboard may be out of date.'}{' '}
            {error}
            <button className="ml-3 underline" onClick={() => void refresh()}>
              Retry refresh
            </button>
          </div>,
          document.body,
        )}
      {!error && offline && (
        <div role="status" className="fixed bottom-2 left-2 z-50 bg-amber-50 p-2 text-xs">
          Live connection lost. Checking for updates.
        </div>
      )}
      {dialog && (
        <ConfirmDialog
          title={dialog.title}
          detail={dialog.detail}
          close={() => show(undefined)}
          confirm={() => {
            show(undefined)
            void run(dialog.job)
          }}
        />
      )}
      {toast &&
        createPortal(
          <div
            role="status"
            className="apcycle-app fixed bottom-24 left-1/2 z-[90] -translate-x-1/2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-medium text-white shadow-xl ap-pop-in"
          >
            {toast}
          </div>,
          document.body,
        )}
    </Context.Provider>
  )
}
