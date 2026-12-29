import { campusUserLabel } from '@/lib/accountIdentity'
import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronDown, LogOut, ShieldCheck, User } from 'lucide-react'
import type { Account } from '@/types'
import { mockMode } from '@/services'

const ROLE_LABELS: Record<Exclude<Account['role'], 'CAMPUS_USER'>, string> = {
  ADMIN: 'Admin',
  TECHNICIAN: 'Technician',
  COLLECTOR: 'Collector',
}

export function StaffUserMenu({
  me,
  go,
  signOut,
  switchUser,
  demoAccounts,
}: {
  go: (name: string) => void
  me: Account
  demoAccounts?: Pick<Account, 'name' | 'id' | 'accountCode'>[]
  signOut: () => void
  switchUser: (id: string) => void
}) {
  const roleLabel = me.role === 'CAMPUS_USER' ? campusUserLabel(me.email) : ROLE_LABELS[me.role]
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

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

  const initials = me.name
    .trim()
    .split(/\s+/)
    .filter((_, i, a) => i === 0 || i === a.length - 1)
    .map((n) => n[0])
    .join('')
    .toUpperCase()

  const statusTone =
    me.status === 'ACTIVE'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : me.status === 'SUSPENDED' || me.status === 'BANNED'
        ? 'bg-red-50 text-[#B91C1C] border-red-200'
        : 'bg-amber-50 text-amber-800 border-amber-200'

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Account menu"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-lg p-1 pr-1.5 text-[#0F172A] hover:bg-slate-50 transition-colors"
      >
        <span className="hidden lg:grid text-right leading-[15px]">
          <strong className="text-[12.5px] font-semibold text-[#0F172A]">{me.name}</strong>
          <span className="text-[11px] font-medium text-[#64748B]">{roleLabel}</span>
        </span>
        <span className="grid size-8 place-items-center rounded-full bg-[#DBEAFE] text-[12px] font-bold text-[#1D4ED8] shrink-0">
          {initials}
        </span>
        <ChevronDown
          className={`hidden lg:block w-3.5 h-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+8px)] w-[240px] rounded-xl border border-[#E2E8F0] bg-white shadow-xl z-40 overflow-hidden ap-pop-in"
        >
          <div className="px-3.5 py-3 border-b border-slate-100 bg-[#F8FAFC]">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-[13px] font-bold text-[#0F172A] truncate">{me.name}</strong>
              <span
                className={`px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wide shrink-0 ${statusTone}`}
              >
                {me.status}
              </span>
            </div>
            <div className="text-[11.5px] text-[#64748B] tabular-nums mt-0.5 truncate">
              {me.accountCode} · {roleLabel}
            </div>
          </div>

          <div className="p-1.5 space-y-0.5">
            {me.role === 'CAMPUS_USER' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false)
                    go('Profile')
                  }}
                  className="w-full h-9 px-2.5 rounded-lg flex items-center gap-2 text-[13px] font-medium text-[#334155] hover:bg-slate-50 text-left transition-colors"
                >
                  <User className="w-4 h-4 text-slate-400" />
                  Profile & Account Code
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false)
                    go('Account Status')
                  }}
                  className="w-full h-9 px-2.5 rounded-lg flex items-center gap-2 text-[13px] font-medium text-[#334155] hover:bg-slate-50 text-left transition-colors"
                >
                  <ShieldCheck className="w-4 h-4 text-slate-400" />
                  Account Status
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false)
                    go('Notifications')
                  }}
                  className="w-full h-9 px-2.5 rounded-lg flex items-center gap-2 text-[13px] font-medium text-[#334155] hover:bg-slate-50 text-left transition-colors"
                >
                  <Bell className="w-4 h-4 text-slate-400" />
                  Notifications
                </button>
                <div className="my-1 border-t border-slate-100" />
              </>
            )}

            {import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && demoAccounts && demoAccounts.length > 0 && (
              <>
                <div className="px-2.5 pt-1 pb-0.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  Switch demo account
                </div>
                {demoAccounts.map(({ id, name, accountCode }) => (
                  <button
                    key={id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false)
                      switchUser(id)
                    }}
                    className={`w-full h-8 px-2.5 rounded-lg flex items-center justify-between text-[12.5px] text-left transition-colors ${
                      id === me.id
                        ? 'bg-blue-50 text-[#1D4ED8] font-semibold'
                        : 'text-[#334155] hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <span className="truncate">{name}</span>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0 ml-2">{accountCode}</span>
                  </button>
                ))}
                <div className="my-1 border-t border-slate-100" />
              </>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                signOut()
              }}
              className="w-full h-9 px-2.5 rounded-lg flex items-center gap-2 text-[13px] font-semibold text-[#B91C1C] hover:bg-red-50 text-left transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
