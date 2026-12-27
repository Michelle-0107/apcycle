import { useEffect, useRef, useState } from 'react'
import {
  CalendarClock,
  ChevronDown,
  Clock,
  Database,
  FlaskConical,
  Lock,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'
import { mockMode } from '@/services'
import { isDemoMode, resetDemoDb, setDemoMode } from '@/data/mockDb'
import { getRoleScenarios, reseedDemoAt } from '@/data/demoScenarios'
import {
  advanceDemoClock,
  formatDemoMytInput,
  getDemoClockState,
  getNextShiftOpenMs,
  getUpcomingSundayLockMs,
  getVirtualNow,
  parseDemoMytInput,
  setDemoEnabled,
  setDemoTime,
  subscribeDemoClock,
} from '@/lib/demoClock'
import { day, hour, myt } from '@/lib/format'
import { useWorkspace } from '@/state/AppContext'

const ROLE_TITLES = {
  ADMIN: 'Admin',
  COLLECTOR: 'Collector',
  TECHNICIAN: 'Technician',
  CAMPUS_USER: 'Campus User',
} as const

export function DemoControl() {
  const { data, pending } = useWorkspace()
  const [open, setOpen] = useState(false)
  const [demoOn, setDemoOn] = useState(isDemoMode)
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null)
  const [clockState, setClockState] = useState(getDemoClockState)
  const [displayNow, setDisplayNow] = useState(getVirtualNow)
  const [showClock, setShowClock] = useState(false)
  const [jump, setJump] = useState('')
  const jumpMs = parseDemoMytInput(jump)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const syncDemo = () => setDemoOn(isDemoMode())
    const syncClock = () => {
      setClockState(getDemoClockState())
      setDisplayNow(getVirtualNow())
      setJump(formatDemoMytInput(getVirtualNow()))
    }
    window.addEventListener('apcycle-demo', syncDemo)
    window.addEventListener('storage', syncDemo)
    const unsub = subscribeDemoClock(syncClock)
    const tick = setInterval(() => setDisplayNow(getVirtualNow()), 1000)
    return () => {
      window.removeEventListener('apcycle-demo', syncDemo)
      window.removeEventListener('storage', syncDemo)
      unsub()
      clearInterval(tick)
    }
  }, [])

  useEffect(() => {
    setActiveScenarioId(null)
  }, [data.me.role])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!mockMode) return null

  const scenarios = getRoleScenarios(data.me.role)
  const claimedStarts = data.slots
    .filter((s) => ['CLAIMED', 'CONFIRMED', 'OPEN'].includes(s.status))
    .map((s) => s.start)

  const handleToggle = () => {
    const next = !demoOn
    if (!next) {
      // Switching back to Real (empty) mode also turns off any virtual clock override.
      setDemoEnabled(false)
      setActiveScenarioId(null)
      setShowClock(false)
    }
    setDemoMode(next)
  }

  const handleResetDemo = () => {
    setDemoEnabled(false)
    setActiveScenarioId(null)
    resetDemoDb()
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Demo Mode data and UI state controls"
        className={`h-9 px-2.5 sm:px-3 rounded-lg border text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
          demoOn
            ? 'border-[#F59E0B] bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7]'
            : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-slate-50'
        }`}
      >
        <FlaskConical className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{demoOn ? 'Demo ON' : 'Demo'}</span>
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            demoOn ? 'bg-[#F59E0B] ap-pulse-dot' : 'bg-[#CBD5E1]'
          }`}
        />
      </button>

      {open && (
        <div className="fixed sm:absolute right-3 left-3 sm:left-auto sm:right-0 top-[60px] sm:top-[calc(100%+8px)] sm:w-[348px] bg-white rounded-xl border border-[#E2E8F0] shadow-xl z-40 overflow-hidden ap-pop-in">
          {/* Header */}
          <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FlaskConical className="w-4 h-4 text-[#1D4ED8] shrink-0" />
              <span className="text-[13px] font-bold text-[#0F172A] truncate">
                Demo Mode · {ROLE_TITLES[data.me.role]}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close demo panel"
              className="w-7 h-7 rounded-lg hover:bg-slate-200/70 text-[#64748B] flex items-center justify-center shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-4 space-y-3.5 max-h-[75vh] overflow-y-auto nice-scroll">
            {/* Primary ON/OFF Switch: Empty Real DB ↔ Populated Demo DB */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[13px] font-semibold text-[#0F172A]">
                  Demo Data
                </div>
                <div className="text-[11.5px] text-[#64748B]">
                  {demoOn ? 'Showing populated demo data' : 'Showing empty real data (default)'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={demoOn}
                onClick={handleToggle}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                  demoOn ? 'bg-[#1D4ED8]' : 'bg-[#CBD5E1]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    demoOn ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {!demoOn ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[12px] text-[#475569] leading-relaxed flex items-start gap-2">
                <Database className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" />
                <span>
                  <strong>Real Mode (Empty)</strong> is active — all roles start with 0 items, 0
                  batches, 0 alerts, and 0 logs. Turn <strong>Demo Data ON</strong> above to load
                  populated data and switch UI states for every role.
                </span>
              </div>
            ) : (
              <>
                {/* Role-Aware UI State / Scenario Switcher */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[#D97706]" />
                    {ROLE_TITLES[data.me.role]} UI States
                  </div>
                  <div className="space-y-1.5">
                    {scenarios.map((s) => {
                      const isActive = activeScenarioId === s.id
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            s.apply()
                            setActiveScenarioId(s.id)
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                            isActive
                              ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                              : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <div
                            className={`text-[12.5px] font-semibold ${
                              isActive ? 'text-[#1D4ED8]' : 'text-[#0F172A]'
                            }`}
                          >
                            {s.label}
                          </div>
                          <div className="text-[11px] text-[#64748B] mt-0.5 leading-snug">
                            {s.desc}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Optional Collapsible Virtual Clock Controls (hidden until expanded) */}
                <div className="rounded-lg border border-[#E2E8F0] overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={showClock}
                    onClick={() => {
                      setJump(formatDemoMytInput(getVirtualNow()))
                      setShowClock((v) => !v)
                    }}
                    className="w-full px-3 py-2 bg-[#F8FAFC] hover:bg-slate-100 flex items-center justify-between text-[11.5px] font-semibold text-[#475569]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Optional Time Controls
                      {clockState.enabled && (
                        <span className="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold">
                          Virtual
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${showClock ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {showClock && (
                    <div className="p-3 space-y-2 border-t border-[#E2E8F0] bg-white">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className="text-[#64748B]">MYT Clock:</span>
                        <span className="font-bold text-[#0F172A] tabular-nums">
                          {myt(displayNow)}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[
                          { label: '-7d', delta: -7 * day },
                          { label: '-1d', delta: -day },
                          { label: '-1h', delta: -hour },
                          { label: '-15m', delta: -15 * 60_000 },
                          { label: '+1m', delta: 60_000 },
                          { label: '+15m', delta: 15 * 60_000 },
                          { label: '+1h', delta: hour },
                          { label: '+1d', delta: day },
                        ].map((btn) => (
                          <button
                            key={btn.label}
                            type="button"
                            onClick={() => advanceDemoClock(btn.delta)}
                            className="h-7 rounded-md border border-[#E2E8F0] bg-white hover:bg-[#EFF6FF] hover:text-[#1D4ED8] text-[11.5px] font-semibold tabular-nums"
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDemoTime(getNextShiftOpenMs(claimedStarts))}
                          className="h-8 px-2 rounded-md border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[11.5px] font-semibold text-[#0F172A] inline-flex items-center justify-center gap-1"
                        >
                          <CalendarClock className="w-3 h-3 text-[#1D4ED8]" />
                          Shift Open
                        </button>
                        <button
                          type="button"
                          onClick={() => setDemoTime(getUpcomingSundayLockMs())}
                          className="h-8 px-2 rounded-md border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[11.5px] font-semibold text-[#0F172A] inline-flex items-center justify-center gap-1"
                        >
                          <Lock className="w-3 h-3 text-[#B45309]" />
                          Sun Lock
                        </button>
                      </div>
                      <label className="block pt-1 text-xs font-semibold text-slate-700">
                        Jump to date and time (MYT)
                        <input
                          type="datetime-local"
                          value={jump}
                          onChange={(event) => setJump(event.target.value)}
                          className="mt-1.5 block w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-2 text-xs tabular-nums"
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={jumpMs === null}
                          onClick={() => { if (jumpMs !== null) setDemoTime(jumpMs) }}
                          className="h-8 flex-1 rounded-md bg-[#1D4ED8] px-2 text-xs font-semibold text-white disabled:opacity-50">
                          Apply Time
                        </button>
                        <button type="button" disabled={!clockState.enabled}
                          onClick={() => setDemoEnabled(false)}
                          className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50">
                          Return to Real Time
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={pending || jumpMs === null}
                        onClick={() => {
                          if (jumpMs === null) return
                          reseedDemoAt(jumpMs)
                          setActiveScenarioId(null)
                        }}
                        className="h-8 w-full rounded-md border border-blue-200 bg-blue-50 px-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                      >
                        Apply &amp; Re-seed at Date
                      </button>
                      <p className="text-[11.5px] leading-4 text-slate-600">
                        Apply Time keeps your actions. Re-seeding replaces unsaved demo actions. Reset Demo restores the default scenario.
                      </p>
                    </div>
                  )}
                </div>

                {/* Reset Demo Data */}
                <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#64748B]">
                    Separate from empty Real DB
                  </span>
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    className="h-8 px-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Demo
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
