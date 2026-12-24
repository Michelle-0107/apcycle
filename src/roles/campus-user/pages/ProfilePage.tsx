import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowLeft, CheckCircle2, QrCode, ShieldAlert, ShieldCheck, User } from 'lucide-react'
import { api } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { day, myt } from '@/lib/format'
import { Pill } from '@/shared/components/Pill'
import { CopyIdButton } from '@/shared/components/CopyIdButton'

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
  const [tab, setTab] = useState<'Profile' | 'QR'>('Profile')
  const [name, setName] = useState(me.name)

  const strikeCount = me.strikeCount ?? 0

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

    const now = Date.now()
    const sixMonthsMs = 180 * day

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
          <Pill tone={strikeCount >= 3 ? 'red' : strikeCount > 0 ? 'amber' : 'emerald'}>
            {strikeCount} / 5 Active Strikes
          </Pill>
        </div>

        {/* 5-Node Strike Escalation Track */}
        <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5 space-y-5">
          <div>
            <div className="text-[12.5px] font-bold text-[#0F172A]">
              Strike Escalation Track (independent 6-month expiry)
            </div>
            <p className="text-[12px] text-[#64748B] mt-0.5">
              Each strike expires independently 180 days after issue. Strike 3 freezes account
              access until Admin unsuspends (keeping all 3 strikes).
            </p>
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

          {/* Per-strike 6-month expiry bars */}
          {me.strikes.length > 0 ? (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <h2 className="text-[13.5px] font-bold text-[#0F172A]">
                Active Strike Expiry Tracker
              </h2>
              {me.strikes.map((issuedAt, idx) => {
                const issuedMs = Date.parse(issuedAt)
                const expiresMs = issuedMs + sixMonthsMs
                const remainingDays = Math.max(0, Math.ceil((expiresMs - now) / day))
                const elapsedPct = Math.min(
                  100,
                  Math.max(5, Math.round(((now - issuedMs) / sixMonthsMs) * 100)),
                )
                return (
                  <div
                    key={`${issuedAt}-${idx}`}
                    className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-amber-600" />
                        <strong className="text-[#0F172A]">Strike #{idx + 1}</strong>
                        <span className="text-slate-500 tabular-nums">
                          Issued {myt(issuedAt)} MYT
                        </span>
                      </div>
                      <span className="font-semibold text-slate-700 tabular-nums">
                        Expires in {remainingDays}d
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1D4ED8]"
                        style={{ width: `${elapsedPct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="grid justify-items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 px-4 py-8 text-center text-[12.5px] text-emerald-900">
              <CheckCircle2 className="w-6 h-6 text-emerald-700" />
              <strong className="text-[13.5px]">No strikes recorded yet</strong>
              <span>
                Your account is in good standing. Cancel bookings before 23:59 MYT the day before to
                keep it clear.
              </span>
            </div>
          )}
        </section>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 bg-slate-100/90 p-1 rounded-lg">
        <button
          type="button"
          onClick={() => setTab('Profile')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[12.5px] font-semibold transition-all ${
            tab === 'Profile'
              ? 'bg-white text-[#1D4ED8] shadow-sm'
              : 'text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          Profile &amp; Security
        </button>
        <button
          type="button"
          onClick={() => setTab('QR')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[12.5px] font-semibold transition-all ${
            tab === 'QR'
              ? 'bg-white text-[#1D4ED8] shadow-sm'
              : 'text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          <QrCode className="w-3.5 h-3.5" />
          Personal Profile QR
        </button>
      </div>

      {tab === 'QR' ? (
        <section className="max-w-[440px] bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-6 text-center space-y-4">
          <div>
            <h2 className="text-[16px] font-bold text-[#0F172A]">Personal Profile QR</h2>
            <p className="text-[12.5px] text-[#64748B] mt-0.5">
              Show this QR code to the Collector for Empty-Queue Direct Walk-In drop-offs.
            </p>
          </div>
          {me.verified ? (
            <div className="mx-auto w-[236px] p-3 rounded-xl border border-slate-200 bg-white shadow-sm grid place-items-center">
              <QRCodeSVG value={me.id} size={206} marginSize={2} />
            </div>
          ) : (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 text-[13px] font-semibold text-amber-900">
              Verify your APU email first to activate your Personal Profile QR.
            </div>
          )}
          <div className="bg-[#F2F4F5] border border-slate-200 rounded-lg py-3 px-4 flex items-center justify-center gap-2">
            <span className="font-mono text-[20px] font-extrabold text-[#0F172A] tabular-nums">
              {me.id}
            </span>
            <CopyIdButton value={me.id} label="APU ID" />
          </div>
          <p className="text-[12px] text-[#64748B]">{me.name} · {me.email}</p>
        </section>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-5 space-y-4">
            <h2 className="text-[15px] font-bold text-[#0F172A]">Personal Information</h2>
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
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-[13.5px] text-[#0F172A]"
                />
              </label>
              <label className="block">
                <span className="block text-[12px] font-semibold text-[#334155] mb-1">APU ID</span>
                <input
                  disabled
                  value={me.id}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-[13.5px] text-slate-500 tabular-nums"
                />
              </label>
              <label className="block">
                <span className="block text-[12px] font-semibold text-[#334155] mb-1">
                  APU Email
                </span>
                <input
                  disabled
                  value={me.email}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-[13.5px] text-slate-500"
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
                  Account Status
                </h2>
                <Pill tone={strikeCount >= 3 ? 'red' : strikeCount > 0 ? 'amber' : 'emerald'}>
                  {strikeCount}/5 strikes
                </Pill>
              </div>
              <p className="text-[13px] text-[#64748B]">
                View your 5-node strike escalation track, access restrictions, and independent
                6-month expiry history.
              </p>
              <button
                type="button"
                onClick={() => go('Account Status')}
                className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#1D4ED8]"
              >
                Open Account Status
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
      )}
    </div>
  )
}
