import { useEffect, useState } from 'react'
import { AlertTriangle, RotateCcw, Sparkles } from 'lucide-react'
import { getRoleScenarios, type DemoScenario } from '@/data/demoScenarios'
import { resetDemoDb } from '@/data/mockDb'
import { setDemoEnabled } from '@/lib/demoClock'
import type { UserRole } from '@/types'

export const ROLE_TITLES = {
  ADMIN: 'Admin',
  COLLECTOR: 'Collector',
  TECHNICIAN: 'Technician',
  CAMPUS_USER: 'Campus User',
} as const

// Keep the selection when the panel closes, but never carry it to another account.
export function useDemoSelection(accountId?: string, onChange?: () => void) {
  const [activeId, setActiveId] = useState<string | null>(null)
  useEffect(() => {
    const clear = () => setActiveId(null)
    clear()
    if (!accountId) return
    window.addEventListener('apcycle-reseed', clear)
    return () => window.removeEventListener('apcycle-reseed', clear)
  }, [accountId])

  return {
    activeId,
    apply(scenario: DemoScenario) {
      scenario.apply()
      setActiveId(scenario.id)
      onChange?.()
    },
    reset() {
      setDemoEnabled(false)
      setActiveId(null)
      resetDemoDb()
      onChange?.()
    },
  }
}

export function DemoScenarioControls({ role, selection }: {
  role: UserRole
  selection: ReturnType<typeof useDemoSelection>
}) {
  return (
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
          {ROLE_TITLES[role]} UI States
        </div>
        <div className="space-y-1.5">
          {getRoleScenarios(role).map((s) => {
            const isActive = selection.activeId === s.id
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => selection.apply(s)}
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
    </>
  )
}

export function DemoResetFooter({ reset }: { reset: () => void }) {
  return (
    <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
      <span className="text-[11px] text-[#64748B]">
        Wipes demo edits · Real DB untouched
      </span>
      <button
        type="button"
        title="Immediately resets the demo database and clears unsaved demo test changes"
        onClick={reset}
        className="h-8 px-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0"
      >
        <RotateCcw className="w-3 h-3" />
        Reset Demo
      </button>
    </div>
  )
}
