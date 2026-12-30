import { useEffect, useRef, useState } from 'react'
import { Database, FlaskConical, X } from 'lucide-react'
import { mockMode } from '@/services'
import { isDemoMode, setDemoMode } from '@/data/mockDb'
import { DemoResetFooter, DemoScenarioControls, ROLE_TITLES, useDemoSelection } from './DemoScenarioControls'
import { setDemoEnabled } from '@/lib/demoClock'
import { useWorkspace } from '@/state/AppContext'

export function DemoControl() {
  const { data } = useWorkspace()
  const [open, setOpen] = useState(false)
  const [demoOn, setDemoOn] = useState(isDemoMode)
  const selection = useDemoSelection(demoOn ? data.me.id : undefined)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const syncDemo = () => setDemoOn(isDemoMode())
    window.addEventListener('apcycle-demo', syncDemo)
    window.addEventListener('storage', syncDemo)
    return () => {
      window.removeEventListener('apcycle-demo', syncDemo)
      window.removeEventListener('storage', syncDemo)
    }
  }, [])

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

  const handleToggle = () => {
    const next = !demoOn
    if (!next) {
      // Switching back to Real (empty) mode also turns off any virtual clock override.
      setDemoEnabled(false)
    }
    setDemoMode(next)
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
        <span className="hidden sm:inline">
          {demoOn ? 'Demo ON' : 'Demo'}
        </span>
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
            {import.meta.env.VITE_DATA_MODE === 'mock' && (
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
            )}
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
                <DemoScenarioControls role={data.me.role} selection={selection} />
                <DemoResetFooter reset={selection.reset} />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
