import { acceptsCheckIn } from '@/lib/timeDisplay'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useEffect, useState } from 'react'
import { Camera, CheckCircle2, Keyboard, ShieldCheck, Wifi, AlertTriangle } from 'lucide-react'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { ConfirmDialog } from '@/shared/components/ConfirmDialog'
import { useWorkspace } from '@/state/AppContext'
import { api } from '@/services'
import { Pill } from '@/shared/components/Pill'
import { CodeInput } from '@/shared/components/CodeInput'

export function LiveQueue() {
  const { data, run, pending } = useWorkspace()
  const [mode, setMode] = useState<'scan' | 'code' | ''>('')
  const [digits, setDigits] = useState(['', '', '', ''])
  const now = useAuthoritativeNow()
  const [leaveConfirm, setLeaveConfirm] = useState(false)
  const [optInOpen, setOptInOpen] = useState(false)

  const openSlot = acceptsCheckIn(data.booth, now)
    ? data.slots.find(x => x.status === 'OPEN' && x.id === data.booth?.slotId) : undefined
  const pausedSlot = data.slots.find((x) => x.status === 'PAUSED')
  const activeSlot = data.slots.find(s => s.id === data.booth?.slotId)
  const isPaused = Boolean(!openSlot && pausedSlot)
  const draining = !openSlot && activeSlot?.status === 'OPEN'
  const myTicket = data.tickets.find(
    (t) => !['COMPLETED', 'NO_SHOW', 'EVICTED', 'LEFT'].includes(t.status),
  )
  const miss = data.bookings.find(
    (b) =>
      b.status === 'NO_SHOW' &&
      openSlot?.id === b.slotId && data.me.status === 'ACTIVE' && data.me.verified && !myTicket &&
      !data.tickets.some(t => t.cooldownUntil && Date.parse(t.cooldownUntil) > now) &&
      !data.tickets.some((t) => t.slotId === b.slotId && !t.bookingId),
  )
  useEffect(() => {
    if (!miss) return
    const key = `apcycle:optin-shown:${data.me.id}:${miss.id}:${miss.status}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch {
      // ignore storage restrictions
    }
    setOptInOpen(true)
  }, [data.me.id, miss?.id, miss?.status])
  const evictedTicket = data.tickets.find(
    (t) => t.status === 'EVICTED' && t.cooldownUntil && Date.parse(t.cooldownUntil) > now,
  )
  const cooldownTicket = data.tickets.find(
    (t) => t.cooldownUntil && Date.parse(t.cooldownUntil) > now,
  )
  const cooldownSec = cooldownTicket?.cooldownUntil
    ? Math.max(0, Math.ceil((Date.parse(cooldownTicket.cooldownUntil) - now) / 1000))
    : 0

  const queueBoard = data.queueBoard
  const board = data.tickets.filter((t) => ['CALLED', 'SERVING', 'WAITING', 'SKIPPED'].includes(t.status))
  const nowCallingCode =
    queueBoard !== undefined
      ? queueBoard.nowCalling
      : (board.find((t) => t.status === 'CALLED' || t.status === 'SERVING')?.ticketCode ??
          board.find((t) => t.status === 'CALLED' || t.status === 'SERVING')?.number ??
          null)
  const upNextCodes =
    queueBoard !== undefined
      ? queueBoard.upNext
      : board
          .filter((t) => t.status === 'WAITING' || t.status === 'SKIPPED')
          .map((t) => t.ticketCode || t.number)
  const myPosition =
    queueBoard !== undefined && queueBoard.position !== null
      ? queueBoard.position
      : myTicket
        ? upNextCodes.indexOf(myTicket.ticketCode || myTicket.number) + 1
        : 0
  const myPositionText = myTicket
    ? myTicket.status === 'CALLED'
      ? 'Now Calling'
      : myTicket.status === 'SERVING'
        ? 'Serving'
        : myTicket.status === 'SKIPPED'
          ? 'Skipped'
          : myPosition > 0
            ? `#${myPosition}`
            : 'Waiting'
    : 'Not queued'
  const anonRows: { code: string; status: string; isMe: boolean; tier: string }[] = [
    ...(nowCallingCode
      ? [
          {
            code: nowCallingCode,
            status: 'NOW CALLING',
            isMe: Boolean(myTicket && (myTicket.ticketCode || myTicket.number) === nowCallingCode),
            tier: nowCallingCode.startsWith('B') ? 'Priority' : 'Normal',
          },
        ]
      : []),
    ...upNextCodes.map((code) => ({
      code,
      status: 'WAITING',
      isMe: Boolean(myTicket && (myTicket.ticketCode || myTicket.number) === code),
      tier: code.startsWith('B') ? 'Priority' : 'Normal',
    })),
  ]
  const joinedCode = digits.join('').toUpperCase()
  const activeAccount = data.me.status === 'ACTIVE' && data.me.verified

  const submitCode = async (code: string) => {
    if (!openSlot || !activeAccount || cooldownSec || myTicket) return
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
        <Pill tone={openSlot ? 'emerald' : isPaused ? 'amber' : 'slate'}>
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              openSlot
                ? 'bg-emerald-500 ap-pulse-dot'
                : isPaused
                  ? 'bg-amber-500'
                  : 'bg-slate-400'
            }`}
          />
          {openSlot ? 'Booth OPEN' : isPaused ? 'Booth Paused' : draining ? 'Check-in closed' : 'Booth Closed'}
        </Pill>
        <span className="text-[12.5px] text-[#64748B]">Atrium Booth A · Level 3 Atrium</span>
      </div>

      {/* Connection Status Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-4 py-3 text-[12.5px] shadow-[0_1px_2px_rgba(15,30,54,0.03)]">
        <Wifi
          className={`w-4 h-4 ${
            openSlot ? 'text-emerald-600' : isPaused ? 'text-amber-600' : 'text-slate-400'
          }`}
        />
        <span className="grow font-medium text-[#334155]">
          {openSlot
            ? 'Connected to Atrium Booth A queue stream'
            : isPaused
              ? 'Atrium Booth A is temporarily paused — check-in resumes when reopened'
              : draining
                ? 'Serving the remaining queue. New check-ins are closed.'
                : 'Booth is currently closed — check Book Slot for next operating window'}
        </span>
        <span className="text-[#64748B] tabular-nums">Rotating booth code</span>
      </div>

      {isPaused && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-[13px] text-amber-950"
        >
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
          <span>
            <strong>Booth Paused.</strong> Queue check-ins are temporarily paused. Check-in
            controls will re-enable once the collector resumes Atrium Booth A.
          </span>
        </div>
      )}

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

      {/* Cooldown / Evicted Alert */}
      {cooldownSec > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-[13px] text-red-900 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />
            <span>
              <strong>
                {evictedTicket
                  ? 'Evicted after 2/2 skips (+1 Strike recorded).'
                  : '5-minute account cooldown active.'}
              </strong>{' '}
              Wait until the countdown reaches 00:00 before rejoining the normal queue.
            </span>
          </div>
          <strong className="text-[18px] font-extrabold font-mono tabular-nums shrink-0">
            {String(Math.floor(cooldownSec / 60)).padStart(2, '0')}:
            {String(cooldownSec % 60).padStart(2, '0')}
          </strong>
        </div>
      )}

      {/* Now Calling / Up Next Summary */}
      {activeSlot && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Now Calling
            </div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-950 tabular-nums">
              {nowCallingCode ?? '—'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Up Next
            </div>
            <div className="mt-1 text-2xl font-extrabold text-[#0F172A] tabular-nums">
              {upNextCodes[0] ?? '—'}
            </div>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
              Your Position
            </div>
            <div className="mt-1 text-2xl font-extrabold text-[#0F172A] tabular-nums">
              {myPositionText}
            </div>
          </div>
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
              {myTicket.ticketCode || myTicket.number}
            </div>
            <div className="text-[13px] text-[#475569] tabular-nums">
              Skips used:{' '}
              <strong>
                {myTicket.skips} / {myTicket.visitorType === 'PRIORITY' ? 3 : 2}
              </strong>
            </div>
            {myTicket.status === 'CALLED' && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[13.5px] font-bold">
                <CheckCircle2 className="w-4 h-4" />
                Your number is called — proceed to Atrium Booth A now!
              </div>
            )}
            {myTicket.status !== 'SERVING' && (
              <div className="pt-2">
                <button
                  type="button"
                  disabled={pending || !activeAccount}
                  onClick={() => setLeaveConfirm(true)}
                  className="h-9 px-4 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-[#B91C1C] text-[12.5px] font-semibold"
                >
                  {myTicket.bookingId ? 'Leave Queue (+1 Strike)' : 'Leave Queue (0 strikes)'}
                </button>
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
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-[12.5px] text-amber-950">
                  <strong>Priority booking {miss.number} marked NO_SHOW (3/3 skips, +1 Strike).</strong>{' '}
                  You can opt in to the Normal Queue to drop off today.
                </div>
                <button
                  type="button"
                  disabled={pending || !activeAccount || cooldownSec > 0}
                  onClick={() => setOptInOpen(true)}
                  className="h-9 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-[12.5px] font-semibold"
                >
                  Opt-In to Normal Queue
                </button>
              </div>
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
                    disabled={!openSlot || cooldownSec > 0 || !activeAccount}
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
                disabled={!openSlot || joinedCode.length !== 4 || pending || cooldownSec > 0 || !activeAccount}
                onClick={() => submitCode(joinedCode)}
                className="h-12 px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-200 disabled:text-slate-500 text-white text-[13.5px] font-semibold transition-colors"
              >
                Join Queue
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={!openSlot || cooldownSec > 0 || !activeAccount}
                onClick={() => setMode('scan')}
                className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-[12.5px] font-semibold text-[#334155] inline-flex items-center gap-1.5"
              >
                <Camera className="w-4 h-4 text-[#1D4ED8]" />
                Scan Booth QR
              </button>
              <button
                type="button"
                disabled={!openSlot || cooldownSec > 0 || !activeAccount}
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
        {anonRows.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-slate-500">
            Queue board is currently empty.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {anonRows.map((row) => (
              <div
                key={`${row.status}-${row.code}`}
                className={`px-5 py-3 flex items-center justify-between gap-3 ${
                  row.isMe ? 'bg-blue-50/50' : ''
                }`}
              >
                <div className="flex items-center gap-3">
                  <strong className="text-[16px] font-extrabold text-[#0F172A] tabular-nums">
                    {row.code}
                  </strong>
                  <Pill tone={row.tier === 'Priority' ? 'blue' : 'slate'}>
                    {row.tier}
                  </Pill>
                  {row.isMe && (
                    <span className="text-[11.5px] font-bold text-[#1D4ED8]">(You)</span>
                  )}
                </div>
                <Pill tone={row.status === 'NOW CALLING' ? 'emerald' : 'slate'}>
                  {row.status}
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
              disabled={!openSlot || pending || !activeAccount || cooldownSec > 0}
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
      {leaveConfirm && myTicket && (
        <ConfirmDialog
          title={myTicket.bookingId ? 'Leave Priority Queue (+1 Strike)?' : 'Leave Normal Queue?'}
          tone="danger"
          description={
            myTicket.bookingId
              ? `Leaving priority ticket ${myTicket.number} will cancel your booking and record +1 Strike (Late Cancellation).`
              : `Leave normal queue ticket ${myTicket.number}? No strikes apply (0 strikes).`
          }
          cancelLabel="Stay in Queue"
          confirmLabel={myTicket.bookingId ? 'Leave (+1 Strike)' : 'Leave Queue'}
          confirmDisabled={pending}
          onCancel={() => setLeaveConfirm(false)}
          onConfirm={async () => {
            const ok = await run(
              () => api.campus.leaveQueue({ id: myTicket.id }),
              myTicket.bookingId ? 'Left priority queue (+1 Strike)' : 'Left normal queue (0 strikes)',
            )
            if (ok) setLeaveConfirm(false)
          }}
        />
      )}

      {optInOpen && miss && (
        <ConfirmDialog
          title="Opt-In to Normal Queue"
          tone="primary"
          description={`Your priority booking ${miss.number} was marked NO_SHOW (+1 Strike). Join the back of the Normal Queue for this live session?`}
          cancelLabel="Not Now"
          confirmLabel="Join Normal Queue"
          confirmDisabled={pending}
          onCancel={() => setOptInOpen(false)}
          onConfirm={async () => {
            const ok = await run(
              () => api.campus.optIn({ id: miss.id }),
              'Joined Normal Queue',
            )
            if (ok) setOptInOpen(false)
          }}
        />
      )}
    </div>
  )
}
