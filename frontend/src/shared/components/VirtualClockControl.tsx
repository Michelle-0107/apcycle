import { useEffect, useRef, useState } from 'react'
import { CalendarClock, Clock, Lock, X } from 'lucide-react'
import { authoritativeNow } from '@/lib/authoritativeClock'
import { day, hour, myt } from '@/lib/format'
import { api, isDemoMode, mockClockTools, mockMode } from '@/services'
import type { ClockStatus } from '@/services/contract'
import { useWorkspace } from '@/state/AppContext'
import { useAuthoritativeNow } from './useAuthoritativeNow'

const shifts = [
  ...(import.meta.env.VITE_DATA_MODE !== 'api' && mockMode
    ? [
        { label: '-7d', delta: -7 * day },
        { label: '-1d', delta: -day },
        { label: '-1h', delta: -hour },
        { label: '-15m', delta: -15 * 60_000 },
      ]
    : []),
  { label: '+1m', delta: 60_000 },
  { label: '+15m', delta: 15 * 60_000 },
  { label: '+1h', delta: hour },
  { label: '+1d', delta: day },
]

function formatInput(ms: number) {
  if (import.meta.env.VITE_DATA_MODE !== 'api' && mockMode)
    return mockClockTools.formatDemoMytInput(ms)
  return new Date(ms + 8 * hour).toISOString().slice(0, 16)
}

function parseInput(value: string) {
  if (import.meta.env.VITE_DATA_MODE !== 'api' && mockMode)
    return mockClockTools.parseDemoMytInput(value)
  const ms = Date.parse(value + ':00+08:00')
  return Number.isFinite(ms) && formatInput(ms) === value ? ms : null
}

const button =
  'h-8 rounded-md border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed'

export function VirtualClockControl() {
  const { data, pending, refresh } = useWorkspace()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<ClockStatus>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [jump, setJump] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const editing = useRef(false)
  const [showDraftHint, setShowDraftHint] = useState(false)
  const now = useAuthoritativeNow()
  const target = parseInput(jump)
  const forwardOnly = status?.allowRewind === false
  const past = forwardOnly && target !== null && target < now
  const ahead = forwardOnly && status.offsetMs > 0
  const visibleShifts = forwardOnly ? shifts.filter(({ delta }) => delta > 0) : shifts

  function update(next: ClockStatus) {
    editing.current = false
    setShowDraftHint(false)
    setStatus(next)
    const ms = Date.parse(next.now)
    setJump(formatInput(next.allowRewind ? ms : ms + 60_000))
  }

  async function execute(command: () => Promise<ClockStatus>, mutation = true) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      update(await command())
      if (!mockMode && mutation) await refresh()
    } catch (e) {
      setStatus(undefined)
      setError(e instanceof Error ? e.message : 'Virtual Clock is unavailable.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (import.meta.env.VITE_DATA_MODE === 'api' || !mockMode) return
    // A mode switch can change capabilities without changing the clock. Ignore
    // unrelated storage writes so they never replace a date being edited.
    let demo = isDemoMode()
    const syncMode = () => {
      const next = isDemoMode()
      if (next === demo) return
      demo = next
      void api.clock.status().then(update)
    }
    window.addEventListener('apcycle-demo', syncMode)
    window.addEventListener('storage', syncMode)
    return () => {
      window.removeEventListener('apcycle-demo', syncMode)
      window.removeEventListener('storage', syncMode)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const topbar = trigger.current?.closest('header')
    // Switching tools is explicit. Ordinary page clicks never dismiss the clock.
    const switchTool = (event: MouseEvent) => {
      const button = event.target instanceof Element ? event.target.closest('button') : null
      if (!button || trigger.current?.parentElement?.contains(button)) return
      if (editing.current) {
        event.stopPropagation()
        setShowDraftHint(true)
        return
      }
      setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[aria-modal="true"]')) setOpen(false)
    }
    const stop =
      import.meta.env.VITE_DATA_MODE !== 'api' && mockMode
        ? mockClockTools.subscribeDemoClock(() => void api.clock.status().then(update))
        : undefined
    topbar?.addEventListener('click', switchTool, true)
    document.addEventListener('keydown', escape)
    return () => {
      topbar?.removeEventListener('click', switchTool, true)
      stop?.()
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  function shiftOpen() {
    if (import.meta.env.VITE_DATA_MODE !== 'api' && mockMode) {
      const starts = data.slots
        .filter((s) => ['CLAIMED', 'CONFIRMED', 'OPEN'].includes(s.status))
        .map((s) => s.start)
      return mockClockTools.mockJump({ target: 'SHIFT_OPEN' }, starts)
    }
    return api.clock.jump({ target: 'SHIFT_OPEN' })
  }

  return (
    <div className="relative">
      <button
        type="button"
        ref={trigger}
        aria-label="Virtual Clock"
        aria-expanded={open}
        onClick={() => {
          if (!open && !busy) void execute(api.clock.status, false)
          setOpen(!open)
        }}
        className="inline-flex h-9 items-center gap-1.5 max-[460px]:px-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        <Clock className="size-4" />
        <span className="hidden lg:inline">Virtual Clock</span>
      </button>
      {open && (
        <section
          aria-label="Virtual Clock controls"
          className="fixed inset-x-3 top-[60px] z-40 max-h-[calc(100dvh-72px)] overflow-auto rounded-xl border border-[#E2E8F0] bg-white text-slate-900 shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[348px]"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2">
            <div>
              <strong className="text-sm">Virtual Clock</strong>
              {showDraftHint && <p role="status" className="text-xs text-amber-800">Apply the time or close the clock before switching tools.</p>}
            </div>
            <button
              type="button"
              aria-label="Close virtual clock"
              onClick={() => setOpen(false)}
              className="inline-flex size-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-200"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="space-y-2 p-3 text-xs">
            {forwardOnly && (
              <p className="text-slate-600">
                Virtual Clock advances time forward only. Saved database records are preserved.
              </p>
            )}
            {error && (
              <div role="alert" className="space-y-2 text-red-700">
                <p>{error}</p>
                <button
                  type="button"
                  className={button + ' px-3'}
                  onClick={() => void execute(api.clock.status, false)}
                >
                  Retry
                </button>
              </div>
            )}
            {!status && busy && <p role="status">Checking clock…</p>}
            {status && (
              <>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-slate-600">
                    MYT Clock{status.isVirtual && ' (virtual)'}
                  </span>
                  <strong className="tabular-nums">{myt(now)}</strong>
                </div>
                <fieldset disabled={busy} className="m-0 min-w-0 space-y-2 border-0 p-0">
                  <div className="grid grid-cols-4 gap-1.5">
                    {visibleShifts.map(({ label, delta }) => (
                      <button
                        key={label}
                        type="button"
                        className={button}
                        onClick={() => {
                          if (status.allowRewind || delta > 0)
                            void execute(() => api.clock.shift({ deltaMs: delta }))
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      className={button}
                      onClick={() => void execute(shiftOpen)}
                    >
                      <CalendarClock className="size-3 text-blue-700" />
                      Shift Open
                    </button>
                    <button
                      type="button"
                      className={button}
                      onClick={() => void execute(() => api.clock.jump({ target: 'SUN_LOCK' }))}
                    >
                      <Lock className="size-3 text-amber-700" />
                      Sun Lock
                    </button>
                  </div>
                  <label className="block pt-1 font-semibold text-slate-700">
                    Jump to date and time (MYT)
                    <input
                      type="datetime-local"
                      value={jump}
                      min={forwardOnly ? formatInput(now) : undefined}
                      onChange={(e) => {
                        editing.current = true
                        setJump(e.target.value)
                      }}
                      className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-xs"
                    />
                  </label>
                  {past && <p className="text-amber-800">Choose a future time.</p>}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      className="h-8 rounded-md bg-blue-700 font-semibold text-white disabled:opacity-50"
                      disabled={target === null || past}
                      onClick={() => {
                        if (target !== null && (status.allowRewind || target >= authoritativeNow()))
                          void execute(() => api.clock.set({ now: new Date(target).toISOString() }))
                      }}
                    >
                      Apply Time
                    </button>
                    <button
                      type="button"
                      className={button}
                      disabled={!status.isVirtual || ahead}
                      onClick={() => void execute(api.clock.reset)}
                    >
                      Return to Real Time
                    </button>
                  </div>
                  {ahead && (
                    <p className="text-slate-600">
                      Virtual time is ahead of real time. Returning would require a separate staging
                      database reset.
                    </p>
                  )}
                  {import.meta.env.VITE_DATA_MODE !== 'api' &&
                    mockMode &&
                    status.allowRewind &&
                    status.canReseed &&
                    isDemoMode() && (
                      <>
                        <button
                          type="button"
                          disabled={pending || target === null}
                          className="h-8 w-full rounded-md border border-blue-200 bg-blue-50 font-semibold text-blue-800 disabled:opacity-50"
                          onClick={() => {
                            if (target === null || !isDemoMode()) return
                            mockClockTools.reseedDemoAt(target)
                            editing.current = false
                            setShowDraftHint(false)
                            window.dispatchEvent(new Event('apcycle-reseed'))
                          }}
                        >
                          Apply &amp; Re-seed at Date
                        </button>
                        <p className="text-slate-600">
                          Apply Time keeps your actions. Re-seeding replaces unsaved demo actions.
                          Reset Demo restores the default scenario.
                        </p>
                      </>
                    )}
                </fieldset>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
