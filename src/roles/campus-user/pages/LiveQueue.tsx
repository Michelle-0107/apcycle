import { useEffect, useState } from 'react'
import { Camera, CheckCircle2, Keyboard, ShieldCheck, Wifi } from 'lucide-react'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { Pill } from '@/shared/components/Pill'
import { CodeInput } from '@/shared/components/CodeInput'

export function LiveQueue() {
  const { data, run, pending } = useWorkspace()
  const [mode, setMode] = useState<'scan' | 'code' | ''>('')
  const [digits, setDigits] = useState(['', '', '', ''])
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const openSlot = data.slots.find((x) => x.status === 'OPEN')
  const myTicket = data.tickets.find((t) => !['DONE', 'REMOVED'].includes(t.status))
  const miss = data.bookings.find(
    (b) =>
      b.status === 'BOOKING_NO_SHOW' &&
      data.slots.some((x) => x.id === b.slotId && x.status === 'OPEN') &&
      !data.tickets.some((t) => t.slotId === b.slotId && !t.bookingId),
  )
  const cooldownTicket = data.tickets.find(
    (t) => t.cooldownUntil && Date.parse(t.cooldownUntil) > now,
  )
  const cooldownSec = cooldownTicket?.cooldownUntil
    ? Math.max(0, Math.ceil((Date.parse(cooldownTicket.cooldownUntil) - now) / 1000))
    : 0

  const board = data.tickets.filter((t) => ['CALLED', 'SERVING', 'WAITING'].includes(t.status))
  const joinedCode = digits.join('').toUpperCase()

  const submitCode = async (code: string) => {
    const ok = await run(() => api.campus.join({ code }), 'Joined Live Queue')
    if (ok) {
      setMode('')
      setDigits(['', '', '', ''])
    }
  }

  return (
    <div className="space-y-4 max-w-[920px]">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
          Live Queue
        </h1>
        <Pill tone={openSlot ? 'emerald' : 'slate'}>
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              openSlot ? 'bg-emerald-500 ap-pulse-dot' : 'bg-slate-400'
            }`}
          />
          {openSlot ? 'Booth OPEN' : 'Booth Closed'}
        </Pill>
        <span className="text-[12.5px] text-[#64748B]">Atrium Booth A · Level 3 Atrium</span>
      </div>

      {/* Connection Status Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-4 py-3 text-[12.5px] shadow-[0_1px_2px_rgba(15,30,54,0.03)]">
        <Wifi className={`w-4 h-4 ${openSlot ? 'text-emerald-600' : 'text-slate-400'}`} />
        <span className="grow font-medium text-[#334155]">
          {openSlot
            ? 'Connected to Atrium Booth A queue stream'
            : 'Booth is currently closed — check Book Slot for next operating window'}
        </span>
        <span className="text-[#64748B] tabular-nums">Rotating booth code</span>
      </div>

      {/* Ownership Transfer Notice */}
      <div className="flex gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-4 text-[13px] text-blue-950">
        <ShieldCheck className="w-5 h-5 shrink-0 text-[#1D4ED8] mt-0.5" />
        <div>
          <strong className="font-bold">Ownership Transfer Notice</strong>
          <p className="text-blue-900/90 mt-0.5">
            Submitting e-waste at the booth permanently transfers ownership to the APU E-Waste
            Initiative.
          </p>
        </div>
      </div>

      {/* Cooldown Alert */}
      {cooldownSec > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900 flex items-center justify-between gap-3">
          <span>
            <strong>5-minute queue cooldown active.</strong> You can rejoin after the timer reaches
            00:00.
          </span>
          <strong className="text-[18px] font-extrabold tabular-nums">
            {String(Math.floor(cooldownSec / 60)).padStart(2, '0')}:
            {String(cooldownSec % 60).padStart(2, '0')}
          </strong>
        </div>
      )}

      {/* Active Ticket Card or Check-In Controls */}
      <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] p-6">
        {myTicket ? (
          <div className="text-center space-y-3 py-4">
            <div className="flex justify-center gap-2">
              <Pill tone={myTicket.status === 'CALLED' ? 'emerald' : 'blue'}>
                {myTicket.status}
              </Pill>
              <Pill tone={myTicket.bookingId ? 'blue' : 'slate'}>
                {myTicket.bookingId ? 'Priority' : 'Normal'}
              </Pill>
            </div>
            <div className="text-[52px] font-black leading-none tracking-tight text-[#1D4ED8] tabular-nums">
              {myTicket.number}
            </div>
            <div className="text-[13px] text-[#475569] tabular-nums">
              Skips used:{' '}
              <strong>
                {myTicket.skips} / {myTicket.bookingId ? 3 : 2}
              </strong>
            </div>
            {myTicket.status === 'CALLED' && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[13.5px] font-bold">
                <CheckCircle2 className="w-4 h-4" />
                Your number is called — proceed to Atrium Booth A now!
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h2 className="text-[15.5px] font-bold text-[#0F172A]">
                Atrium Booth A · Queue Check-In
              </h2>
              <p className="text-[13px] text-[#64748B] mt-0.5">
                Scan the live rotating QR or enter the 4-character booth code displayed at the
                counter.
              </p>
            </div>

            {miss && (
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => api.campus.optIn({ id: miss.id }), 'Joined Normal queue')}
                className="w-full sm:w-auto h-10 px-4 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[13px] font-semibold"
              >
                Join Normal Queue after Missed Booking ({miss.number})
              </button>
            )}

            {/* 4-Box Inline Code Entry */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center gap-2">
                {digits.map((d, i) => (
                  <input
                    key={i}
                    type="text"
                    maxLength={1}
                    aria-label={`Code character ${i + 1}`}
                    value={d}
                    disabled={!openSlot || cooldownSec > 0}
                    onChange={(e) => {
                      const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                      const next = [...digits]
                      next[i] = v
                      setDigits(next)
                      if (v && i < 3) {
                        const sibling = e.target.nextElementSibling as HTMLInputElement | null
                        sibling?.focus()
                      }
                    }}
                    className="w-12 h-12 rounded-xl border border-slate-300 bg-[#F8FAFC] text-center text-[20px] font-extrabold text-[#0F172A] uppercase tabular-nums focus:bg-white focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-700/20 disabled:opacity-50"
                  />
                ))}
              </div>
              <button
                type="button"
                disabled={!openSlot || joinedCode.length !== 4 || pending || cooldownSec > 0}
                onClick={() => submitCode(joinedCode)}
                className="h-12 px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[13.5px] font-semibold transition-colors"
              >
                Join Queue
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={!openSlot || cooldownSec > 0}
                onClick={() => setMode('scan')}
                className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-[12.5px] font-semibold text-[#334155] inline-flex items-center gap-1.5"
              >
                <Camera className="w-4 h-4 text-[#1D4ED8]" />
                Scan Booth QR
              </button>
              <button
                type="button"
                disabled={!openSlot || cooldownSec > 0}
                onClick={() => setMode('code')}
                className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-[12.5px] font-semibold text-[#334155] inline-flex items-center gap-1.5"
              >
                <Keyboard className="w-4 h-4 text-slate-500" />
                Use Keypad Input
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Privacy-Safe Live Queue Board */}
      <section className="bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(15,30,54,0.05)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <h2 className="text-[14.5px] font-bold text-[#0F172A]">Live Queue Board</h2>
          <span className="text-[12px] text-[#64748B]">Ticket numbers only · Privacy-safe</span>
        </div>
        {board.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-slate-500">
            Queue board is currently empty.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {board.map((t) => (
              <div
                key={t.id}
                className={`px-5 py-3 flex items-center justify-between gap-3 ${
                  myTicket?.id === t.id ? 'bg-blue-50/50' : ''
                }`}
              >
                <div className="flex items-center gap-3">
                  <strong className="text-[16px] font-extrabold text-[#0F172A] tabular-nums">
                    {t.number}
                  </strong>
                  <Pill tone={t.bookingId ? 'blue' : 'slate'}>
                    {t.bookingId ? 'Priority' : 'Normal'}
                  </Pill>
                  {myTicket?.id === t.id && (
                    <span className="text-[11.5px] font-bold text-[#1D4ED8]">(You)</span>
                  )}
                </div>
                <Pill tone={t.status === 'CALLED' || t.status === 'SERVING' ? 'emerald' : 'slate'}>
                  {t.status}
                </Pill>
              </div>
            ))}
          </div>
        )}
      </section>

      {mode && (
        <CenteredModal title="Booth Check-In" onRequestClose={() => setMode('')}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              const code = String(new FormData(e.currentTarget).get('code') ?? '').trim()
              if (code) void submitCode(code)
            }}
          >
            <CodeInput camera={mode === 'scan'} label="Four-character booth code" />
            <button
              type="submit"
              disabled={pending || data.me.status !== 'ACTIVE'}
              className="w-full h-10 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13.5px] font-semibold"
            >
              Join Queue
            </button>
            <p className="text-[12px] text-[#64748B] text-center">
              Priority: 3 skips max · Registered walk-in: 2 skips max before +1 strike and 5-minute
              cooldown.
            </p>
          </form>
        </CenteredModal>
      )}
    </div>
  )
}
