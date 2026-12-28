import { campusUserLabel } from '@/lib/accountIdentity'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { activeStrikeIds } from '@/lib/timeDisplay'
import { useState } from 'react'
import { ArrowLeft, CheckCircle2, Clock, ShieldAlert, ShieldCheck } from 'lucide-react'
import { api } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { formatDate, myt } from '@/lib/format'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'

const STRIKE_REASON_LABELS: Record<string, string> = {
  BOOKING_NO_SHOW: 'Priority Booking No-Show',
  NORMAL_QUEUE_NO_SHOW: 'Normal Queue No-Show',
  LATE_CANCELLATION: 'Late Cancellation',
}

export function ProfilePage({
  status = false,
  go,
}: {
  status?: boolean
  go: (v: string) => void
}) {
  const {
    data: { me },
    run,
    pending,
  } = useWorkspace()
  const [name, setName] = useState(me.name)

  const activeIds = activeStrikeIds(me, useAuthoritativeNow())
  const strikeCount = me.strikes.length ? activeIds.size : (me.strikeCount ?? 0)
  const isSuspended = me.status === 'SUSPENDED' || me.strikesPaused

  if (status) {
    const nodes = [
      { n: 0, label: 'Clear', sub: 'Good standing' },
      { n: 2, label: 'Warning', sub: '2 strikes' },
      { n: 3, label: 'Suspended', sub: 'Read-only freeze' },
      { n: 4, label: 'Re-Susp.', sub: '4 strikes' },
      { n: 5, label: 'Banned', sub: 'Permanent' },
    ]
    const activeIdx =
      strikeCount === 0
        ? 0
        : strikeCount <= 2
          ? 1
          : strikeCount === 3
            ? 2
            : strikeCount === 4
              ? 3
              : 4

    return (
      <div className="max-w-[820px] space-y-4">
        <button
          type="button"
          onClick={() => go('Profile')}
          className="inline-flex h-8 items-center gap-1.5 text-[12.5px] font-semibold text-slate-600 hover:text-[#1D4ED8]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Profile
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
            Account Status
          </h1>
          <div className="flex items-center gap-2">
            {isSuspended && <Pill tone="amber" icon={Clock}>Clock Paused</Pill>}
            <Pill tone={strikeCount >= 3 ? 'red' : strikeCount > 0 ? 'amber' : 'emerald'}>
              {strikeCount} / 5 Active Strikes
            </Pill>
          </div>
        </div>

        {/* 5-Node Strike Escalation Track */}
        <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[12.5px] font-bold text-[#0F172A]">
                Strike Escalation Track (Rolling 6-Month Expiry)
              </div>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                Each strike rolls forward the 6-month expiry clock. Strike 3 freezes account access
                until Admin unsuspends (strikes remain on record).
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[12px]">
              <span className="text-slate-500">Rolling Expiry: </span>
              <strong className={isSuspended ? 'text-amber-700' : 'text-[#0F172A]'}>
                {isSuspended
                  ? 'Clock Paused'
                  : strikeCount > 0 && me.strikesExpireAt
                    ? formatDate(me.strikesExpireAt)
                    : 'No active strikes'}
              </strong>
            </div>
          </div>

          <div className="relative pt-1 pb-2">
            <div className="absolute left-6 right-6 top-4 h-1 rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  strikeCount >= 3 ? 'bg-red-500' : strikeCount > 0 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${(activeIdx / 4) * 100}%` }}
              />
            </div>
            <div className="relative grid grid-cols-5 gap-1">
              {nodes.map((node, i) => {
                const reached = i <= activeIdx
                const current = i === activeIdx
                const color =
                  !reached
                    ? 'bg-white border-slate-200 text-slate-400'
                    : node.n >= 3
                      ? 'bg-red-600 border-red-600 text-white'
                      : node.n >= 2
                        ? 'bg-amber-500 border-amber-500 text-white'
                        : 'bg-emerald-600 border-emerald-600 text-white'
                return (
                  <div key={node.n} className="flex flex-col items-center text-center gap-1.5">
                    <span
                      className={`w-7 h-7 rounded-full border-2 text-[11.5px] font-bold grid place-items-center tabular-nums ${color} ${
                        current ? 'ring-4 ring-slate-100' : ''
                      }`}
                    >
                      {node.n}
                    </span>
                    <div className="text-[11.5px] font-bold text-[#0F172A] leading-tight">
                      {node.label}
                    </div>
                    <div className="hidden sm:block text-[10.5px] text-[#64748B]">{node.sub}</div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Strike History List (date + reason) */}
          {me.strikes.length > 0 ? (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <h2 className="text-[13.5px] font-bold text-[#0F172A]">Strike History</h2>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-[#F8FAFC]">
                {me.strikes.map((s, idx) => (
                  <div
                    key={s.id}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                      <div>
                        <strong className="text-[#0F172A]">
                          Strike #{idx + 1} · {STRKE_LABEL(s.reason)}
                        </strong>
                        <div className="text-[11.5px] text-slate-500 tabular-nums">
                          Issued {myt(s.at)} MYT{s.ref ? ` · Ref ${s.ref}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="font-semibold text-slate-700">
                      {!activeIds.has(s.id) ? 'Expired' : isSuspended
                        ? 'Clock Paused'
                        : strikeCount > 0 && me.strikesExpireAt
                          ? `Expires ${formatDate(me.strikesExpireAt)}`
                          : 'Active'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid justify-items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 px-4 py-8 text-center text-[12.5px] text-emerald-900">
              <CheckCircle2 className="w-6 h-6 text-emerald-700" />
              <strong className="text-[13.5px]">No strikes recorded</strong>
              <span>
                Your account is in good standing. Cancel bookings before 23:59 MYT the night before
                to keep it clear.
              </span>
            </div>
          )}
        </section>
      </div>
    )
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold text-[#0F172A]">Personal Information</h2>
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 font-mono text-[12px] font-bold text-[#0F172A]">
            {me.accountCode}
            <CopyIdButton value={me.accountCode} label="Account Code" />
          </span>
        </div>

        <form
          className="space-y-3.5"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) {
              void run(() => api.campus.updateProfile({ name: name.trim() }), 'Profile updated')
            }
          }}
        >
          <label className="block">
            <span className="block text-[12px] font-semibold text-[#334155] mb-1">
              Full Name
            </span>
            <input
              type="text"
              required
              disabled={me.status !== 'ACTIVE'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[13.5px] text-[#0F172A] disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
            />
            {me.status === 'SUSPENDED' && (
              <span className="mt-1 block text-[11.5px] text-amber-700">
                Name editing is disabled while your account is suspended.
              </span>
            )}
          </label>
          <label className="block">
            <span className="block text-[12px] font-semibold text-[#334155] mb-1">
              Account Code (for booth lookup)
            </span>
            <input
              disabled
              value={me.accountCode}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 font-mono text-[13.5px] text-slate-600 tabular-nums"
            />
          </label>
          <label className="block">
            <span className="block text-[12px] font-semibold text-[#334155] mb-1">
              Campus user type
            </span>
            <input
              disabled
              value={campusUserLabel(me.email)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-[13.5px] text-slate-600 tabular-nums"
            />
          </label>
          <label className="block">
            <span className="block text-[12px] font-semibold text-[#334155] mb-1">
              APU Email
            </span>
            <input
              disabled
              value={me.email}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-[13.5px] text-slate-600"
            />
          </label>
          <button
            type="submit"
            disabled={pending || me.status !== 'ACTIVE' || !name.trim()}
            className="h-10 px-5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[13.5px] font-semibold transition-colors"
          >
            Save Changes
          </button>
        </form>
      </section>

      <div className="space-y-4">
        <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold text-[#0F172A] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
              Account Status &amp; Strikes
            </h2>
            <Pill tone={strikeCount >= 3 ? 'red' : strikeCount > 0 ? 'amber' : 'emerald'}>
              {strikeCount}/5 strikes
            </Pill>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12.5px] flex items-center justify-between">
            <span className="text-slate-600">Rolling 6-month expiry</span>
            <strong className={isSuspended ? 'text-amber-700' : 'text-[#0F172A]'}>
              {isSuspended
                ? 'Clock Paused'
                : strikeCount > 0 && me.strikesExpireAt
                  ? formatDate(me.strikesExpireAt)
                  : 'Clear'}
            </strong>
          </div>
          {me.strikes.length > 0 && (
            <ul className="m-0 list-none p-0 divide-y divide-slate-100 rounded-lg border border-slate-200 text-[12px]">
              {[...me.strikes].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 3).map((s) => (
                <li key={s.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#0F172A]">{STRKE_LABEL(s.reason)}</span>
                  <span className="text-slate-500 tabular-nums">{formatDate(s.at)}</span>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => go('Account Status')}
            className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#1D4ED8]"
          >
            View Strike History &amp; Escalation
          </button>
        </section>

        <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5 space-y-2">
          <h2 className="text-[15px] font-bold text-[#0F172A]">Password &amp; Security</h2>
          <p className="text-[13px] text-[#64748B]">
            To change your password, sign out and choose Forgot password on the sign-in screen.
          </p>
        </section>
      </div>
    </div>
  )
}

function STRKE_LABEL(reason: string) {
  return STRIKE_REASON_LABELS[reason] ?? reason.replaceAll('_', ' ')
}
