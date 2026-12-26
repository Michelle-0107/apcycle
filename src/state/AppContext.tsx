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
import { api, watchQueue } from '@/services'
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
  const serial = useRef(0),
    lock = useRef(false)
  const refresh = useCallback(async () => {
    const n = ++serial.current
    try {
      const d = await api.shared.dashboard()
      if (serial.current === n) {
        set(d)
        fail('')
      }
    } catch (e) {
      if (serial.current === n) fail((e as Error).message)
    }
  }, [])
  useEffect(() => {
    const stop = watchQueue(refresh, (e) => fail((e as Error).message))
    window.addEventListener('storage', refresh)
    window.addEventListener('apcycle-clock', refresh)
    window.addEventListener('apcycle-demo', refresh)
    return () => {
      stop()
      window.removeEventListener('storage', refresh)
      window.removeEventListener('apcycle-clock', refresh)
      window.removeEventListener('apcycle-demo', refresh)
    }
  }, [refresh])
  useEffect(() => {
    const t = setTimeout(() => tell(''), 4200)
    return () => clearTimeout(t)
  }, [toast])
  async function run(job: () => Promise<unknown>, message = 'Saved') {
    if (lock.current) return false
    lock.current = true
    busy(true)
    try {
      await job()
      await refresh()
      tell(message)
      return true
    } catch (e) {
      tell((e as Error).message)
      return false
    } finally {
      lock.current = false
      busy(false)
    }
  }
  const signOut = () =>
    void run(async () => {
      await api.auth.logout()
      onSession(null)
    })
  if (error)
    return (
      <>
        <Failure message={error} retry={refresh} />
        <button onClick={signOut}>Sign out</button>
      </>
    )
  if (!data) return <Loading />
  const switchUser = (id: string) =>
    void run(async () => {
      serial.current += 1
      const next = await api.auth.demo({ id })
      set(undefined)
      onSession(next)
    })
  return (
    <Context.Provider
      value={{
        data,
        run,
        refresh,
        pending,
        unread: data.notifications.filter((n) => !n.read && !isQueueNotification(n)).length,
        ask: (title, detail, job) => show({ title, detail, job }),
        signOut,
        switchUser,
      }}
    >
      {children}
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
