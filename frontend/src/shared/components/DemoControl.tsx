import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Database,
  FlaskConical,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'
import { switchHybridMode } from '@/lib/dataMode'
import { mockMode } from '@/services'
import { isDemoMode, resetDemoDb, setDemoMode } from '@/data/mockDb'
import { getRoleScenarios } from '@/data/demoScenarios'
import { setDemoEnabled } from '@/lib/demoClock'
import { useWorkspace } from '@/state/AppContext'

const ROLE_TITLES = {
  ADMIN: 'Admin',
  COLLECTOR: 'Collector',
  TECHNICIAN: 'Technician',
  CAMPUS_USER: 'Campus User',
} as const

export function DemoControl() {
  const { data } = useWorkspace()
  const [open, setOpen] = useState(false)
  const [demoOn, setDemoOn] = useState(isDemoMode)
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const syncDemo = () => setDemoOn(isDemoMode())
    const clearScenario = () => setActiveScenarioId(null)
    window.addEventListener('apcycle-reseed', clearScenario)
    window.addEventListener('apcycle-demo', syncDemo)
    window.addEventListener('storage', syncDemo)
    return () => {
      window.removeEventListener('apcycle-demo', syncDemo)
      window.removeEventListener('storage', syncDemo)
      window.removeEventListener('apcycle-reseed', clearScenario)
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
  const handleToggle = () => {
    if (import.meta.env.VITE_DATA_MODE === 'hybrid') return switchHybridMode()
    const next = !demoOn
    if (!next) {
      // Switching back to Real (empty) mode also turns off any virtual clock override.
      setDemoEnabled(false)
      setActiveScenarioId(null)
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
                  {import.meta.env.VITE_DATA_MODE === 'hybrid'
                    ? 'Turn off to reload with the live API.'
                    : demoOn ? 'Showing populated demo data' : 'Showing empty real data (default)'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Demo Data"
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
                <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11.5px] text-amber-950 leading-snug flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Switching a UI state preset or clicking <strong>Reset Demo</strong> immediately
                    wipes unsaved test changes in the demo database (separate from Real Mode).
                  </span>
                </div>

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

                {/* Reset Demo Data */}
                <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#64748B]">
                    Wipes demo edits · Real DB untouched
                  </span>
                  <button
                    type="button"
                    title="Immediately resets the demo database and clears unsaved demo test changes"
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
