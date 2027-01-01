import { REPORT_PERIODS } from '@/shared/components/formatLabels'
import { QUEUE_COOLDOWN_MS } from '@/lib/queueCooldown'
import { campusEmail, isAccountCode, validEmail } from '@/lib/accountIdentity'
import { projectAccount, projectGuestTicket, sanitizeDashboardDto } from './projection'
import { publishMockInvalidation } from './realtimeBus'
import { httpApi, validateNotificationRead } from './httpApi'
import {
  expiry,
  batchTotals,
  batchChecksum,
  ledgerDimension,
  account,
  activeDbKey,
  isDemoMode,
  dbKey,
  loadDb,
  roster,
  type Database,
} from '@/data/mockDb'
import {
  day,
  hour,
  iso,
  beforeBookingCutoff,
  claimLimit,
  precise,
  settlement,
  monday,
  units,
} from '@/lib/format'
import {
  buildValidatedReportSummary,
  getReportDataBounds,
  rptParseYMD,
  validateCustomDateRange,
} from '@/roles/admin/components/reportUtils'
import { validPhoto, evidenceDataUrl } from '@/lib/image'
import { aggregateReport, resolveVerifiedReportItems, BatchSnapshotError } from '@/lib/reporting'
import {
  categories,
  rewardCategories,
  rejectionReasons,
  type NotificationKind,
  type BoothStatus,
  keys,
  type Account,
  type ReportExportRecord,
  type Device,
  type Intake,
  type Item,
  type Slot,
  type Ticket,
  type Handover,
  type RecyclingBatch,
  type Booking,
  type UserRole,
  type DataWipeStatus,
} from '@/types'
import {
  advanceDemoClock, getDemoClockState, getNextShiftOpenMs, getUpcomingSundayLockMs,
  getVirtualNow, setDemoEnabled, setDemoTime,
} from '@/lib/demoClock'
import { ApiError, type ApcycleApi, type ClockStatus } from './contract'
type Sync<T> = {
  [K in keyof T]: T[K] extends (...args: infer P) => Promise<infer R>
    ? (...args: P) => R | Promise<R>
    : Sync<T[K]>
}
function check(
  value: unknown,
  msg = 'This action is no longer available.',
  status = 409,
): asserts value {
  if (!value) throw new ApiError(status, msg)
}
function valid(value: unknown, msg = 'Check the supplied values.') {
  check(value, msg, 422)
}
function find<T extends { id: string }>(list: T[], id?: string) {
  const row = list.find((x) => x.id === id)
  check(row, 'Record not found.', 400)
  return row
}
function sameIds(ids: string[], expected: string[]) {
  return (
    Array.isArray(ids) &&
    Array.isArray(expected) &&
    ids.length > 0 &&
    ids.length === expected.length &&
    new Set(ids).size === ids.length &&
    expected.every((id) => ids.includes(id)) &&
    new Set(expected).size === expected.length
  )
}
function validBatchItem(i: Item, techId: string) {
  const m = i.materials
  return (
    i.status === 'AWAITING_BATCH' &&
    i.ownerTechId === techId &&
    i.slaEvaluated &&
    (i.outcome === 'DIRECT_RECYCLE' || i.outcome === 'BER_RECYCLE') &&
    i.initialWeightKg !== null &&
    positive(i.initialWeightKg) &&
    i.actualWeightKg !== null &&
    positive(i.actualWeightKg) &&
    m &&
    keys.every((k) => precise(m[k])) &&
    keys.reduce((sum, k) => sum + units(m[k]), 0) === units(i.actualWeightKg) &&
    (!m.otherKg ||
      (typeof m.otherNote === 'string' &&
        m.otherNote.trim().length > 0 &&
        m.otherNote.trim().length <= 120))
  )
}
function device(d: Device): Device {
  valid(
    categories.includes(d.category) &&
      ['SMALL', 'MEDIUM', 'LARGE'].includes(d.sizeTier) &&
      d.model.trim(),
    'Enter category, size and model.',
  )
  return { category: d.category, sizeTier: d.sizeTier, model: d.model.trim() }
}
function intake(d: Intake) {
  valid(
    validPhoto(d.photo) && typeof d.isHazardous === 'boolean',
    'One evidence photo under 500 KB is required.',
  )
  return { ...device(d), isHazardous: d.isHazardous, photo: d.photo }
}
const openItem = (i: Item) => ['INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH'].includes(i.status)
const editable = (i: Item) => ['INSPECTING', 'UNDER_REPAIR'].includes(i.status)
const active = (t: Ticket) => !['COMPLETED', 'NO_SHOW', 'EVICTED', 'LEFT'].includes(t.status)
const positive = (n: number) => precise(n) && n > 0
const wiped = (w: DataWipeStatus) => ['DATA_WIPED', 'STORAGE_REMOVED', 'NO_STORAGE'].includes(w)
// Mock credentials are local to this browser. Production authentication lives on the server.
async function encodePassword(password: string, salt = crypto.randomUUID() as string) {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode(salt), iterations: 600000, hash: 'SHA-256' },
    key,
    256,
  )
  return salt + ':' + btoa(String.fromCharCode(...new Uint8Array(bits)))
}
function service(db: Database, now: number) {
  const { accounts, slots, items, handovers, tickets, bookings, settings: s } = db
  let at = iso(now)
  const week = monday(now),
    session = sessionStorage.getItem(dbKey) ?? localStorage.getItem(dbKey + '.remember')
  let actor = 'SYSTEM'
  function accountSequence() {
    const prefix = 'ACC-' + iso(now + 8 * hour).slice(0, 4) + '-'
    const counters = (db.sequences ??= {})
    const latest = accounts.reduce(
      (n, a) =>
        a.accountCode.startsWith(prefix)
          ? Math.max(n, Number(a.accountCode.slice(prefix.length)))
          : n,
      counters[prefix] ?? 0,
    )
    check(Number.isSafeInteger(latest + 1) && latest < 999999, 'Account number range exhausted.')
    return (counters[prefix] = latest + 1)
  }
  function id(prefix: string, width = 3) {
    const rows: Record<string, { id: string }[]> = {
      LOG: db.auditLogs,
      HND: handovers,
      RB: db.batches,
      APC: items,
      REJ: db.rejections,
      PAY: db.payouts,
      OPS: db.opsLedger,
      VCH: db.vouchers,
      RWD: db.rewards,
    }
    const records =
      prefix === 'DEC'
        ? bookings.flatMap((b) => b.items)
        : prefix.startsWith('BKG-')
          ? bookings
          : prefix === 'RPT'
            ? db.reportExports
            : rows[prefix]
    if (!records) {
      let key: string
      do {
        check(Number.isSafeInteger(++db.serial), 'Identifier range exhausted.')
        key = prefix + '-' + String(db.serial).padStart(width, '0')
      } while (accounts.some((a) => a.id === key) || tickets.some((t) => t.visitor === key))
      return key
    }
    const sequences = (db.sequences ??= {})
    const next =
      Math.max(
        sequences[prefix] ?? 0,
        records.reduce(
          (n, r) =>
            r.id.startsWith(prefix + '-') ? Math.max(n, Number(r.id.slice(prefix.length + 1))) : n,
          0,
        ),
      ) + 1
    check(Number.isSafeInteger(next), 'Identifier range exhausted.')
    sequences[prefix] = next
    return prefix + '-' + String(next).padStart(width, '0')
  }
  const log = (action: string, ref: string, detail = '', beneficiary?: string, delta?: number) => {
    db.auditLogs.unshift({ id: id('LOG', 4), actor, action, ref, detail, beneficiary, delta, at })
  }
  function mail(purpose: import('@/types').EmailPurpose, email: string, ref: string) {
    db.emails.push({ purpose, email, ref, at })
  }
  function admins(kind: NotificationKind, ref: string, message: string) {
    for (const a of accounts)
      if (a.role === 'ADMIN' && a.status === 'ACTIVE') notify(a.id, kind, ref, message)
  }
  function notify(userId: string, kind: NotificationKind, refId: string, message: string) {
    const recipient = accounts.find((a) => a.id === userId)
    if (!recipient) return
    const role = recipient.role === 'CAMPUS_USER' ? 'campus' : recipient.role.toLowerCase()
    const schedule = [
      'BOOKING_CONFIRMED',
      'BOOKING_RESCHEDULED',
      'BOOKING_CANCELLED',
      'URGENT_BOOTH_CLOSURE',
      'DROP_REQUESTED',
      'DROP_DECISION',
      'SLOT_ASSIGNED',
      'BOOTH_CLOSED_ALERT',
    ].includes(kind)
    const account = [
      'STRIKE_ISSUED',
      'ACCOUNT_SUSPENDED',
      'ACCOUNT_UNSUSPENDED',
      'STAKE_RESET',
    ].includes(kind)
    const page = schedule
      ? role === 'campus'
        ? 'bookings'
        : 'schedule'
      : account
        ? role === 'campus'
          ? 'status'
          : 'payouts'
        : kind === 'OPS_POINTS_SETTLED'
          ? 'payouts'
          : kind === 'BATCH_PENDING_ADMIN' || kind === 'BATCH_CONFIRMED'
            ? 'batches'
            : kind === 'HANDOVER_AWAITING' || kind === 'HANDOVER_CONFIRMED'
              ? 'handovers'
              : 'items'
    db.notifications.unshift({
      id: crypto.randomUUID(),
      kind,
      refId,
      category: schedule ? 'SCHEDULE_COMPLIANCE' : account ? 'ACCOUNTS_REWARDS' : 'OPERATIONS',
      targetUrl: '/' + role + '/' + page + '/' + encodeURIComponent(refId),
      title: message.split(' · ')[0],
      userId,
      message,
      at,
      read: false,
    })
  }
  function cancelBooking(b: Booking, late: boolean) {
    b.status = 'CANCELLED'
    if (late) strike(b.visitor, 'LATE_CANCELLATION', b.id)
    notify(b.visitor, 'BOOKING_CANCELLED', b.id, 'Booking cancelled · ' + b.id)
  }
  function ledger(
    a: Account,
    type: Database['opsLedger'][number]['type'],
    amount: number,
    ref: string,
  ) {
    if (!amount) return
    const deduction = ['NO_SHOW_PENALTY', 'WEEKLY_MISS_PENALTY', 'CASH_PAYOUT'].includes(type)
    const dimension = ledgerDimension(type)
    db.opsLedger.unshift({
      dimension,
      id: id('OPS', 1),
      userId: a.id,
      type,
      amount,
      ref,
      note: type,
      at,
      debitAccount: deduction ? dimension : 'SYSTEM_OPS_POOL',
      creditAccount:
        type === 'CASH_PAYOUT' ? 'PAYOUT_DISBURSED' : deduction ? 'SYSTEM_OPS_POOL' : dimension,
    })
  }
  function ops(
    a: Account,
    n: number,
    ref: string,
    type: 'SHIFT_REWARD' | 'TECH_DISPOSITION_REWARD' | 'CASH_PAYOUT',
  ) {
    a.opsPointsBalance = (units(a.opsPointsBalance ?? 0) + units(n)) / 100
    ledger(a, type, Math.abs(n), ref)
    log(n < 0 ? 'OPS_POINTS_REDEEMED' : 'OPS_POINTS_AWARDED', ref, '', a.id, n)
    notify(a.id, 'OPS_POINTS_SETTLED', ref, (n > 0 ? '+' : '') + n + ' Ops Points · ' + ref)
  }
  function eligibleDonor(visitor: string) {
    return accounts.some(
      (a) => a.id === visitor && a.role === 'CAMPUS_USER' && a.status === 'ACTIVE' && a.verified,
    )
  }
  function releaseVisits(visitor: string) {
    for (const b of bookings)
      if (b.visitor === visitor && b.status === 'CONFIRMED') cancelBooking(b, false)
    for (const t of tickets) {
      if (!active(t) || (t.visitor !== visitor && t.donorUserId !== visitor)) continue
      t.status = 'LEFT'
      t.deadline = null
      t.remaining = 0
      const forms = t.bookingId ? find(bookings, t.bookingId).items.map((d) => d.id) : [t.id]
      const collector = slots.find((x) => x.id === t.slotId)?.collectorId
      for (const formId of forms) {
        const p = db.pendingPhotos[collector + ':' + formId]
        if (p?.url) Object.assign(p, { url: null, version: p.version + 1, updatedAt: at })
      }
    }
  }
  function strike(visitor: string, reason: Account['strikes'][number]['reason'], ref: string) {
    const a = find(accounts, visitor)
    if (a.role !== 'CAMPUS_USER' || a.status !== 'ACTIVE') return
    expireStrikes(Date.parse(at))
    a.strikes.push({ active: true, id: crypto.randomUUID(), at, reason, ref })
    a.strikeCount++
    a.strikesPaused = [3, 4].includes(a.strikeCount)
    a.strikesExpireAt = a.strikeCount < 3 ? iso(expiry(at)) : null
    if (a.strikesPaused) a.status = 'SUSPENDED'
    if (a.strikeCount >= 5) a.status = 'BANNED'
    if (a.status !== 'ACTIVE') releaseVisits(visitor)
    log(reason, ref, visitor)
    notify(visitor, 'STRIKE_ISSUED', ref, 'Strike Issued · ' + reason + ' · ' + ref)
    if (a.strikesPaused) {
      notify(visitor, 'ACCOUNT_SUSPENDED', ref, 'Account Suspended · ' + ref)
      log('ACCOUNT_SUSPENDED', visitor, reason)
    }
    if (a.status === 'BANNED') log('ACCOUNT_BANNED', visitor, reason)
  }
  function cancelBookings(slot: Slot) {
    for (const b of bookings.filter((b) => b.slotId === slot.id && b.status === 'CONFIRMED')) {
      b.status = 'CANCELLED'
      notify(
        b.visitor,
        'URGENT_BOOTH_CLOSURE',
        b.id,
        'Urgent Booth Closure · Atrium Booth A · ' +
          b.id +
          ' cancelled due to a roster change. No strike.',
      )
      mail('URGENT_BOOTH_CLOSURE', find(accounts, b.visitor).email, b.id)
    }
  }
  function closeSlot(slot: Slot) {
    delete slot.emergencyReady
    slot.status = 'TEMPORARILY_CLOSED'
    cancelBookings(slot)
  }
  function recordAttendance(slot: Slot, outcome: 'COMPLETED' | 'NO_SHOW', awarded: number) {
    db.attendance.push({
      slotId: slot.id,
      collectorId: slot.collectorId!,
      week: iso(Date.parse(slot.week)),
      at,
      outcome,
      policy: { first: s.first, extra: s.extra, stakeLoss: s.stakeLoss },
      awarded,
    })
  }
  function evaluateWeek(w: number, roster: Slot[]) {
    const end = w + 7 * day - 60000
    if (now < end || db.settled.some((v) => Date.parse(v) === w)) return
    at = iso(end)
    db.settled.push(iso(w))
    const emptySlots = Math.max(0, ...roster.map((x) => x.emptySlotsAtLock ?? 0))
    for (const a of accounts) {
      if (a.role !== 'COLLECTOR' || Date.parse(a.createdAt) > end) continue
      const own = db.attendance.filter((x) => x.collectorId === a.id)
      const current = own.filter((x) => Date.parse(x.week) === w)
      const missed = current.some((x) => x.outcome === 'NO_SHOW')
      const worked = current.filter((x) => x.outcome === 'COMPLETED').length
      const prior = own.filter(
        (x) =>
          x.outcome === 'COMPLETED' && Date.parse(x.week) < w && Date.parse(x.week) >= w - 28 * day,
      ).length
      const active = a.status === 'ACTIVE'
      const eligible =
        active &&
        emptySlots > 0 &&
        !missed &&
        !worked &&
        prior < 3 &&
        end - Date.parse(a.createdAt) >= s.collectorGraceDays * day
      const charged = eligible ? Math.min(s.miss, a.opsPointsBalance ?? 0) : 0
      db.weeklyEvaluations.push({
        collectorId: a.id,
        week: iso(w),
        at,
        active,
        graceDays: s.collectorGraceDays,
        miss: s.miss,
        emptySlots,
        worked,
        prior,
        missed,
        charged,
      })
      if (eligible) {
        a.opsPointsBalance = (units(a.opsPointsBalance ?? 0) - units(charged)) / 100
        ledger(a, 'WEEKLY_MISS_PENALTY', charged, iso(w))
        log('WEEKLY_MISS', iso(w), '', a.id, -charged)
      }
    }
  }
  function evaluateSlot(slot: Slot, lock: number) {
    const start = Date.parse(slot.start)
    const a = accounts.find((a) => a.id === slot.collectorId)
    const recorded = db.attendance.some(
      (x) => x.slotId === slot.id && x.collectorId === slot.collectorId,
    )
    // Seeded and pre-migration slots already settled. Import their attendance without paying again.
    if (a && !recorded && (slot.missed || slot.status === 'COMPLETED')) {
      at = iso(start + (slot.missed ? -hour / 2 : 2 * hour))
      const paid = db.opsLedger
        .filter(
          (l) =>
            l.userId === a.id &&
            l.ref === slot.id &&
            (l.type === 'STAKE_TOP_UP' || l.type === 'SHIFT_REWARD'),
        )
        .reduce((sum, l) => sum + l.amount, 0)
      recordAttendance(slot, slot.missed ? 'NO_SHOW' : 'COMPLETED', paid)
    }
    if (now < lock) return
    at = iso(lock)
    if (slot.status === 'UNCLAIMED') closeSlot(slot)
    if (slot.status === 'PENDING_DROP') {
      slot.status = 'CLAIMED'
      log('DROP_REJECTED', slot.id, 'Roster lock')
      notify(
        slot.collectorId!,
        'DROP_DECISION',
        slot.id,
        'Drop request declined at roster lock · ' + slot.id,
      )
      delete slot.dropReason
    }
    if (!a || recorded) return
    const deadline =
      start + (slot.status === 'CONFIRMED' || slot.emergencyReady ? hour / 4 : -hour / 2)
    if ((slot.status === 'CLAIMED' || slot.status === 'CONFIRMED') && now >= deadline) {
      at = iso(deadline)
      recordAttendance(slot, 'NO_SHOW', 0)
      slot.missed = true
      closeSlot(slot)
      const penalty = Math.min(a.depositStakePts!, s.stakeLoss)
      a.depositStakePts = a.depositStakePts! - penalty
      ledger(a, 'NO_SHOW_PENALTY', penalty, slot.id)
      log('NO_SHOW', slot.id, a.id, a.id, -penalty)
      log('BOOTH_AUTO_CLOSED', slot.id, a.id)
      admins('BOOTH_CLOSED_ALERT', slot.id, 'Booth auto-closed · ' + slot.id)
    }
    if (
      ['OPEN', 'PAUSED'].includes(slot.status) &&
      now >= start + 2 * hour &&
      !tickets.some((t) => t.slotId === slot.id && active(t))
    ) {
      at = iso(start + 2 * hour)
      slot.status = 'COMPLETED'
      const worked = db.attendance.filter(
        (x) =>
          x.collectorId === a.id &&
          Date.parse(x.week) === Date.parse(slot.week) &&
          x.outcome === 'COMPLETED',
      )
      const remaining = Math.max(0, 70 - worked.reduce((sum, x) => sum + x.awarded, 0))
      const earned = worked.length >= 3 ? 0 : Math.min(remaining, worked.length ? s.extra : s.first)
      recordAttendance(slot, 'COMPLETED', earned)
      const topUp = Math.min(75 - a.depositStakePts!, earned)
      a.depositStakePts = a.depositStakePts! + topUp
      ledger(a, 'STAKE_TOP_UP', topUp, slot.id)
      if (earned > topUp) ops(a, earned - topUp, slot.id, 'SHIFT_REWARD')
      for (const b of bookings) {
        if (b.slotId !== slot.id || b.status !== 'CONFIRMED') continue
        b.status = 'NO_SHOW'
        strike(b.visitor, 'BOOKING_NO_SHOW', b.id)
      }
    }
  }
  function expireStrikes(time: number) {
    for (const a of accounts)
      if (
        a.role === 'CAMPUS_USER' &&
        a.status === 'ACTIVE' &&
        !a.strikesPaused &&
        a.strikesExpireAt &&
        Date.parse(a.strikesExpireAt) <= time
      ) {
        for (const strike of a.strikes) strike.active = false
        a.strikeCount = 0
        a.strikesExpireAt = null
      }
  }
  function tick() {
    // A clock rewind can strand an eviction in the future. Reconcile before
    // reads and join checks using the same transaction clock that issued it.
    for (const ticket of tickets) {
      if (ticket.status !== 'EVICTED' || ticket.cooldownUntil === undefined ||
          (ticket.visitorType !== 'NORMAL_GUEST' && ticket.visitorType !== 'NORMAL_REGISTERED')) continue
      const until = ticket.cooldownUntil
      const end = typeof until === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(until)
        ? Date.parse(until) : NaN
      if (!Number.isFinite(end) || end > now + QUEUE_COOLDOWN_MS) delete ticket.cooldownUntil
    }
    for (const a of accounts) {
      if (a.role !== 'CAMPUS_USER') continue
      // Legacy and seeded strikes are appended in issue order.
      a.strikes.forEach((strike, index) => {
        strike.active ??= index >= a.strikes.length - a.strikeCount
      })
    }
    for (const photo of Object.values(db.pendingPhotos))
      if (photo.url && photo.updatedAt && now - Date.parse(photo.updatedAt) >= day) {
        photo.url = null
        photo.version++
        photo.updatedAt = at
      }
    for (const v of db.vouchers) if (Date.parse(v.expiresAt) <= now) v.status = 'EXPIRED'
    for (const b of bookings)
      if (b.status === 'CONFIRMED' && !eligibleDonor(b.visitor)) releaseVisits(b.visitor)
    for (const t of tickets)
      if (active(t) && t.donorUserId !== null && !eligibleDonor(t.donorUserId))
        releaseVisits(t.visitor)

    const last = slots.length ? Math.max(...slots.map((x) => Date.parse(x.week))) : week - 7 * day
    for (let w = last + 7 * day; w <= week + 7 * day; w += 7 * day) slots.push(...roster(w))
    // Evaluate each MYT week in order, before any command may change policy or staff status.
    for (const w of [...new Set(slots.map((x) => Date.parse(x.week)))].sort((a, b) => a - b)) {
      const group = slots
        .filter((x) => Date.parse(x.week) === w)
        .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
      const lock = w - day
      if (now >= lock - 60000) {
        const empty = group.filter((x) => !x.collectorId).length
        for (const slot of group) slot.emptySlotsAtLock ??= empty
      }
      for (const slot of group) evaluateSlot(slot, lock)
      evaluateWeek(w, group)
    }
    at = iso(now)
    expireStrikes(now)
  }
  const me = accounts.find((a) => a.id === session)
  function allowed(a?: Account) {
    return a && (a.status === 'ACTIVE' || a.status === 'SUSPENDED' || a.status === 'DEACTIVATED')
  }
  function guard(group: string, method: string) {
    if (group === 'auth' || group === 'guest') return
    check(me && allowed(me), 'Please sign in again.', 403)
    const roles: Record<string, UserRole[]> = {
      admin: ['ADMIN'],
      collector: ['COLLECTOR'],
      tech: ['TECHNICIAN'],
      staff: ['TECHNICIAN', 'COLLECTOR'],
      campus: ['CAMPUS_USER'],
    }
    check(
      group === 'shared' ||
        (roles[group]?.includes(me.role) && (me.status === 'ACTIVE' || group === 'staff')),
      'Access restricted.',
      403,
    )
    if (me.status !== 'ACTIVE' && method === 'read') throw new ApiError(403, 'Read-only account')
    actor = me.id
  }
  function login(a: Account, remember = false) {
    if (a.status === 'BANNED')
      throw new ApiError(403, 'Account permanently banned.', 'ACCOUNT_BANNED')
    check(allowed(a), 'Account unavailable.', 403)
    sessionStorage.setItem(dbKey, a.id)
    if (remember) localStorage.setItem(dbKey + '.remember', a.id)
    return projectAccount(a)
  }
  function challenge(
    a: { id: string; email: string },
    purpose: 'SIGNUP_VERIFICATION' | 'STAFF_INVITE',
  ) {
    const token = crypto.randomUUID().slice(0, 8)
    db.tokens[a.id] = { token, expires: iso(now + day) }
    mail(purpose, a.email, a.id)
    return { email: a.email, demoToken: token }
  }
  function verify(id: string, token: string) {
    const t = db.tokens[id]
    check(
      token && t?.token === token && Date.parse(t.expires) > now,
      'Invalid or expired code.',
      403,
    )
    delete db.tokens[id]
  }
  function verifyAdminPasskey(passkey: unknown) {
    const attempts = (db.passkeyAttempts[actor] ??= { failures: 0, lockedUntil: 0 })
    const locked = () =>
      new ApiError(403, 'Passkey locked.', 'PASSKEY_LOCKED', iso(attempts.lockedUntil), 0)
    if (now < attempts.lockedUntil) throw locked()
    valid(typeof passkey === 'string' && passkey.trim(), 'Passkey required.')
    if (passkey !== (import.meta.env.VITE_MOCK_ADMIN_PASSKEY || 'APCycle-Demo-2026')) {
      if (++attempts.failures >= 5) {
        attempts.lockedUntil = now + hour / 2
        attempts.failures = 0
      }
      // Persist only the failed attempt, without committing a failed command.
      const saved = loadDb(now)
      saved.passkeyAttempts[actor] = attempts
      localStorage.setItem(activeDbKey(), JSON.stringify(saved))
      if (now < attempts.lockedUntil) throw locked()
      throw new ApiError(
        403,
        'Invalid passkey.',
        'PASSKEY_INVALID',
        undefined,
        5 - attempts.failures,
      )
    }
    delete db.passkeyAttempts[actor]
  }

  const pending = Object.values(db.registrations)
  const identityTaken = (id: string, email: string) =>
    [...accounts, ...pending].some((a) => a.id === id || a.email.toLowerCase() === email)
  const live = () => slots.find((x) => x.status === 'OPEN')
  function booth(): BoothStatus {
    const slot = slots.find((s) => s.status === 'OPEN' || s.status === 'PAUSED')
    const end = slot ? Date.parse(slot.start) + 2 * hour : 0
    const checkInOpen = slot?.status === 'OPEN' && now >= Date.parse(slot.start) && now < end
    return {
      serverTime: at,
      slotId: slot?.id ?? null,
      status: slot ? (slot.status === 'OPEN' ? 'OPEN' : 'PAUSED') : 'CLOSED',
      checkInOpen,
      checkInUntil: slot ? iso(end) : null,
      codeExpiresAt: checkInOpen ? iso(Math.min(end, (Math.floor(now / 45000) + 1) * 45000)) : null,
    }
  }
  function boothCode() {
    const state = booth()
    if (!state.checkInOpen) return ''
    const seed = Array.from(state.slotId!).reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0)
    return ((seed + Math.floor(now / 45000)) % 36 ** 4).toString(36).toUpperCase().padStart(4, '0')
  }
  function browser() {
    let key = localStorage.getItem(dbKey + '.guest')
    if (!key) {
      key = 'G-' + crypto.randomUUID()
      localStorage.setItem(dbKey + '.guest', key)
    }
    return key
  }
  function join(
    visitor: string,
    input: string,
    direct = false,
    override = false,
    opt = false,
    guest = false,
  ) {
    const slot = live()
    valid(typeof input === 'string', 'Enter a booth code.')
    check(guest || eligibleDonor(visitor), 'Verified active campus account required.')
    check(
      slot && booth().checkInOpen && (direct || opt || boothCode() === input.trim().toUpperCase()),
      'Booth closed or code expired.',
    )
    check(
      !tickets.some(
        (t) =>
          t.visitor === visitor &&
          (active(t) || (t.cooldownUntil && Date.parse(t.cooldownUntil) > now)),
      ),
      'Already queued or on a five-minute cooldown.',
    )
    const b = bookings.find(
      (b) => !guest && b.visitor === visitor && b.slotId === slot.id && b.status === 'CONFIRMED',
    )
    if (b) check(!tickets.some((t) => t.bookingId === b.id))
    if (
      !b &&
      !opt &&
      !direct &&
      bookings.some(
        (b) => b.slotId === slot.id && b.visitor === visitor && b.status === 'NO_SHOW',
      ) &&
      !tickets.some((t) => t.visitor === visitor && t.slotId === slot.id && !t.bookingId)
    )
      throw new ApiError(409, 'Choose normal queue after a missed booking.')
    const queueKey = 'Q:' + slot.id
    const sequences = (db.sequences ??= {})
    let number = b?.number
    if (!number) {
      const previous = tickets.reduce(
        (max, t) =>
          t.slotId === slot.id && /^Q\d+$/.test(t.number)
            ? Math.max(max, Number(t.number.slice(1)))
            : max,
        sequences[queueKey] ?? 0,
      )
      sequences[queueKey] = previous + 1
      number = 'Q' + String(previous + 1).padStart(3, '0')
    }
    check(number.length === 4, 'Queue number range exhausted.')
    const t: Ticket = {
      id: crypto.randomUUID(),
      ticketCode: number,
      donorUserId: guest ? null : visitor,
      entrySource: direct
        ? 'DIRECT_WALK_IN'
        : b
          ? 'PRE_BOOKED'
          : opt
            ? 'MISSED_BOOKING_OPT_IN'
            : 'QR_WALK_IN',
      visitorType: b ? 'PRIORITY' : guest ? 'NORMAL_GUEST' : 'NORMAL_REGISTERED',
      visitor,
      number,
      slotId: slot.id,
      status: direct ? 'SERVING' : 'WAITING',
      bookingId: b?.id,
      skips: 0,
      deadline: null,
      remaining: 60000,
      override: direct && !b && override,
    }
    const first = tickets.findIndex(
      (x) => ['WAITING', 'SKIPPED'].includes(x.status) && !x.bookingId,
    )
    if (b && first >= 0) tickets.splice(first, 0, t)
    else tickets.push(t)
    return t
  }
  function board(visitor: string) {
    const slot = slots.find((x) => x.status === 'OPEN' || x.status === 'PAUSED')
    const queue = tickets.filter((t) => t.slotId === slot?.id && active(t))
    const current = queue.find((t) => t.status === 'CALLED' || t.status === 'SERVING')
    const waiting = queue.filter((t) => t !== current)
    const position = waiting.findIndex((t) => t.visitor === visitor) + 1
    return {
      nowCalling: current?.ticketCode ?? null,
      position: position || null,
      upNext: waiting.map((t) => t.ticketCode),
    }
  }
  const project = (t: Ticket) => ({ ...t, queueBoard: board(t.visitor), booth: booth() })
  function callNext(id: string) {
    const t = find(tickets.filter(active), id)
    check(t.donorUserId === null || eligibleDonor(t.donorUserId))
    check(
      ['WAITING', 'SKIPPED'].includes(t.status) &&
        live()?.collectorId === actor &&
        live()?.id === t.slotId &&
        tickets.find(active) === t &&
        !tickets.some((x) => ['CALLED', 'SERVING'].includes(x.status)),
    )
    t.status = 'CALLED'
    t.deadline = now + 60000
  }
  function ticket(key: string, status: Ticket['status'] = 'CALLED') {
    const t = find(tickets.filter(active), key)
    check(t.status === status && live()?.id === t.slotId && live()?.collectorId === actor)
    return t
  }
  function finish(t: Ticket) {
    if (t.bookingId) {
      const b = find(bookings, t.bookingId)
      check(
        b.items.every((i) => i.status !== 'PENDING'),
        'Resolve each declaration first.',
      )
      b.status = 'COMPLETED'
    }
    t.status = 'COMPLETED'
  }
  function resolve(t: Ticket, dec: string | undefined, result: string) {
    if (!t.bookingId) {
      check(!dec && result !== 'MISSING')
      return
    }
    const b = find(bookings, t.bookingId),
      d = find(b.items, dec)
    check(d.status === 'PENDING')
    if (result === 'MISSING') d.status = 'MISSING'
    else if (result.startsWith('REJ-')) {
      d.status = 'REJECTED'
      d.rejectionId = result
    } else {
      d.status = 'ACCEPTED'
      d.itemId = result
    }
  }
  function processed(t: Ticket) {
    return (
      items.filter((i) => i.ticketId === t.id).length +
      db.rejections.filter((r) => r.ticketId === t.id).length
    )
  }
  function pendingPhoto(formId: string) {
    const visit = tickets.find((t) => t.status === 'SERVING' && t.slotId === live()?.id)
    const editableItem = items.some(
      (i) => i.id === formId && i.status === 'RECEIVED' && i.collectorId === actor,
    )
    check(
      editableItem ||
        (visit &&
          live()?.collectorId === actor &&
          (visit.bookingId
            ? find(bookings, visit.bookingId).items.some(
                (d) => d.id === formId && d.status === 'PENDING',
              )
            : visit.id === formId)),
      'Form no longer available.',
    )
    const row = db.pendingPhotos[actor + ':' + formId] ?? {
      formId,
      version: 0,
      updatedAt: null,
      url: null,
    }
    return editableItem && !row.url ? { ...row, savedUrl: find(items, formId).photo } : row
  }
  function writePhoto(
    formId: string,
    expectedVersion: number,
    url: string | null,
    submitted?: string,
  ) {
    const current = pendingPhoto(formId)
    if (
      current.version !== expectedVersion ||
      (submitted && current.url && current.url !== submitted)
    )
      throw new ApiError(409, 'Refresh the form photo.', 'PHOTO_VERSION_CONFLICT')
    const next = { formId, url, updatedAt: at, version: current.version + 1 }
    db.pendingPhotos[actor + ':' + formId] = next
    return pendingPhoto(formId)
  }
  function workload(a: Account) {
    return (
      handovers
        .filter((h) => h.assignedTechId === a.id && h.status === 'AWAITING')
        .reduce((n, h) => n + h.items.length, 0) +
      items.filter((i) => i.ownerTechId === a.id && openItem(i)).length
    )
  }
  const latest = (a: Account) =>
    Math.max(
      -Infinity,
      ...handovers
        .filter((h) => h.assignedTechId === a.id && h.confirmedAt)
        .map((h) => Date.parse(h.confirmedAt!)),
    )
  const techs = () => accounts.filter((a) => a.role === 'TECHNICIAN' && a.status === 'ACTIVE')
  const due = (i: Item) => iso(now + (i.isHazardous ? s.hazardHours : s.normalHours) * hour)
  function owned(key: string) {
    const i = find(items, key)
    check(i.ownerTechId === actor && editable(i) && !i.batchId && !i.slaEvaluated)
    return i
  }
  function slotFor(key: string, status: Slot['status']) {
    const x = find(slots, key)
    check(x.status === status && x.collectorId === actor)
    return x
  }
  function assign(x: Slot, a: Account) {
    check(a.role === 'COLLECTOR' && a.status === 'ACTIVE' && x.collectorId !== a.id)
    check(
      slots.filter(
        (y) =>
          Date.parse(y.week) === Date.parse(x.week) &&
          y.collectorId === a.id &&
          y.status !== 'TEMPORARILY_CLOSED',
      ).length < claimLimit(a.depositStakePts!),
      'Weekly stake limit reached.',
    )
    check(!db.attendance.some((row) => row.slotId === x.id && row.collectorId === a.id))
    x.collectorId = a.id
    x.status = 'CLAIMED'
    delete x.emergencyReady
    delete x.missed
  }
  function bookingNumber(slotId: string) {
    const x = find(slots, slotId)
    check(
      now >= Date.parse(x.week) - day &&
        beforeBookingCutoff(now, x.start) &&
        x.status === 'CLAIMED',
      'Booking window closed.',
    )
    const number = ['B001', 'B002', 'B003', 'B004', 'B005'].find(
      (n) =>
        !bookings.some((b) => b.slotId === slotId && b.status === 'CONFIRMED' && b.number === n),
    )
    check(number, 'Slot full.')
    return number
  }
  function replay(key: string, request: string) {
    valid(typeof key === 'string' && key.trim(), 'An idempotency key is required.')
    const op = db.operations.find((x) => x.userId === actor && x.key === key)
    check(!op || op.request === request, 'This operation key was used for a different request.')
    return op?.ref
  }
  function itemSlot(i: Item) {
    return find(tickets, i.ticketId).slotId
  }
  function awaitingItems(h: Handover) {
    if (h.origin === 'ADMIN_REASSIGN') {
      const rows = items.filter((i) => h.items.includes(i.id))
      check(
        h.status === 'AWAITING' && !h.confirmedAt &&
        sameIds(h.items, rows.map((i) => i.id)) &&
        rows.every((i) =>
          i.ownerTechId === null && i.batchId === null && openItem(i) &&
          (editable(i) ? !i.slaEvaluated && i.slaDueAt === null : i.slaEvaluated) &&
          !handovers.some((other) => other !== h && other.status === 'AWAITING' && other.items.includes(i.id)),
        ),
      )
      return rows
    }
    const rows = items.filter((i) => i.handoverId === h.id)
    check(
      h.status === 'AWAITING' &&
        !h.confirmedAt &&
        sameIds(
          h.items,
          rows.map((i) => i.id),
        ) &&
        rows.every(
          (i) =>
            i.status === 'HANDOVER_SUBMITTED' &&
            i.collectorId === h.collectorId &&
            itemSlot(i) === h.slotId &&
            i.ownerTechId === h.assignedTechId &&
            !i.slaDueAt &&
            !i.slaEvaluated &&
            !i.batchId,
        ),
    )
    return rows
  }
  function lockedItems(b: RecyclingBatch) {
    const rows = items.filter((i) => i.batchId === b.id)
    check(
      b.status === 'PENDING_ADMIN' &&
        Number.isSafeInteger(b.version) && b.version >= 1 &&
        batchChecksum(b) === db.batchChecks[b.id] &&
        /^REC-\d{3}$/.test(b.recyclerId) &&
        b.recyclerSnapshot?.id === b.recyclerId &&
        typeof b.recyclerSnapshot.name === 'string' &&
        b.recyclerSnapshot.name.trim() &&
        validPhoto(b.handoverPhoto) &&
        b.receipt?.id === 'RCP-' + b.id &&
        b.receipt.stamp === 'PENDING_ADMIN' &&
        Date.parse(b.receipt.createdAt) === Date.parse(b.submittedAt) &&
        sameIds(
          b.items,
          rows.map((i) => i.id),
        ) &&
        rows.every((i) => validBatchItem(i, b.techId)) &&
        !db.batches.some((other) => other !== b && other.items?.some((id) => b.items.includes(id))),
      'Batch evidence or linked items changed.',
    )
    const totals = batchTotals(rows, b.items, b.recyclerSnapshot)
    check(
      totals.totalWeightKg === b.totalWeightKg &&
        keys.every((k) => totals.materialsTotal[k] === b.materialsTotal?.[k]) &&
        JSON.stringify(totals.itemSnapshots) === JSON.stringify(b.itemSnapshots),
      'Batch weights or item snapshots changed.',
    )
    return rows
  }
  const handlers: Sync<Omit<ApcycleApi, 'clock'>> = {
    auth: {
      session: () => (me && allowed(me) ? projectAccount(me) : null),
      recover({ email }) {
        email = email.trim().toLowerCase()
        const a = accounts.find((a) => a.email === email && a.verified)
        if (!a) return { email }
        const token = crypto.randomUUID().slice(0, 8)
        mail('PASSWORD_RESET', a.email, a.id)
        db.resets ??= {}
        db.resets[a.id] = { token, expires: iso(now + hour / 4) }
        return { email, demoToken: token }
      },
      async resetPassword({ email, token, password }) {
        const a = accounts.find((a) => a.email === email.trim().toLowerCase() && a.verified)
        const reset = a && db.resets?.[a.id]
        check(
          a && reset && reset.token === token && Date.parse(reset.expires) > now,
          'Invalid or expired code.',
          403,
        )
        valid(password.length >= 8, 'Use at least eight characters.')
        db.credentials[a.id] = await encodePassword(password)
        delete db.resets[a.id]
      },
      async login({ identity, password, remember }) {
        const email = typeof identity === 'string' ? identity.trim().toLowerCase() : ''
        check(validEmail(email), 'Invalid credentials.', 403)
        const a = accounts.find((account) => account.email.trim().toLowerCase() === email)
        const saved = a && db.credentials[a.id]
        check(
          a &&
            saved &&
            (saved.includes(':')
              ? await encodePassword(password, saved.split(':')[0])
              : password) === saved,
          'Invalid credentials.',
          403,
        )
        return login(a, remember)
      },
      logout() {
        sessionStorage.removeItem(dbKey)
        localStorage.removeItem(dbKey + '.remember')
      },
      demo: ({ id }) => {
        check(
          ['A01', 'T01', 'T02', 'C01', 'C02', 'TP068419', 'TP068420'].includes(id),
          'Demo accounts only.',
          403,
        )
        return login(find(accounts, id))
      },
      async register({ name, email, password }) {
        email = email.trim().toLowerCase()
        valid(
          name.trim() && campusEmail(email) && password.length >= 8,
          'Use your full name, an official APU email and at least eight password characters.',
        )
        const id = crypto.randomUUID()
        check(!identityTaken(id, email), 'Account exists.')
        const registration = {
          id,
          email,
          name: name.trim(),
          credential: await encodePassword(password),
        }
        db.registrations[id] = registration
        return challenge(registration, 'SIGNUP_VERIFICATION')
      },
      resendVerification({ email }) {
        const a = pending.find((a) => a.email === email.trim().toLowerCase())
        check(a)
        return challenge(a, 'SIGNUP_VERIFICATION')
      },
      verifyEmail({ email, token }) {
        const r = pending.find((a) => a.email === email.trim().toLowerCase())
        check(r)
        verify(r.id, token)
        const a = account(r.id, r.name, 'CAMPUS_USER', r.email, now, accountSequence())
        accounts.push(a)
        db.credentials[r.id] = r.credential
        delete db.registrations[r.id]
        return login(a)
      },
      async activate({ email, token, password }) {
        const a = accounts.find((a) => a.email === email.trim().toLowerCase())
        check(a && a.status === 'INVITED')
        verify(a.id, token)
        a.status = 'ACTIVE'
        a.verified = true
        valid(password.length >= 8, 'Use at least eight characters.')
        db.credentials[a.id] = await encodePassword(password)
        return login(a)
      },
    },
    guest: {
      booth,
      join: ({ code }) => {
        const t = join(browser(), code, false, false, false, true)
        return projectGuestTicket(t, board(t.visitor), booth())
      },
      ticket() {
        const visitor = browser()
        const t = tickets.find(
          (t) =>
            t.visitorType === 'NORMAL_GUEST' &&
            t.visitor === visitor &&
            (active(t) ||
              (t.status === 'EVICTED' && t.cooldownUntil && Date.parse(t.cooldownUntil) > now)),
        )
        return t ? projectGuestTicket(t, board(t.visitor), booth()) : null
      },
      leave() {
        const t = tickets.find(
          (t) => t.visitorType === 'NORMAL_GUEST' && t.visitor === browser() && active(t),
        )
        check(t && t.status !== 'SERVING')
        t.deadline = null
        t.status = 'LEFT'
      },
    },
    shared: {
      async uploadEvidence(file) {
        check(
          me?.status === 'ACTIVE' && ['COLLECTOR', 'TECHNICIAN'].includes(me.role),
          'Access restricted.',
          403,
        )
        const photo = await evidenceDataUrl(file)
        check(photo, 'Invalid evidence file.', 422)
        return { key: actor + '/' + crypto.randomUUID(), url: photo }
      },
      dashboard() {
        if (me!.status === 'DEACTIVATED')
          return sanitizeDashboardDto({ ...db, me: me!, leaderboard: [], code: '' })
        const admin = me!.role === 'ADMIN',
          campus = me!.role === 'CAMPUS_USER',
          staff = me!.status === 'ACTIVE' && !campus,
          col = staff && me!.role === 'COLLECTOR',
          tech = staff && me!.role === 'TECHNICIAN'
        const ownItems = items.filter(
          (i) =>
            admin ||
            (campus && i.donorUserId === actor) ||
            (col && i.collectorId === actor) ||
            (tech &&
              (i.status === 'HANDOVER_SUBMITTED'
                ? handovers.some(
                    (h) =>
                      h.status === 'AWAITING' &&
                      h.id === i.handoverId &&
                      h.assignedTechId === actor &&
                      h.items.includes(i.id),
                  )
                : i.ownerTechId === actor || (i.ownerTechId === null && handovers.some(
                    (h) => h.origin === 'ADMIN_REASSIGN' && h.status === 'AWAITING' &&
                      h.assignedTechId === actor && h.items.includes(i.id),
                  )))),
        )
        let verified: Item[] = []
        if (admin || campus) {
          try {
            verified = resolveVerifiedReportItems(items, db.batches)
          } catch (error) {
            if (campus && error instanceof BatchSnapshotError)
              throw new ApiError(409, 'Impact data unavailable.')
            throw error
          }
        }
        return sanitizeDashboardDto({
          me: me!,
          serverTime: at,
          booth: booth(),
          queueBoard: campus ? board(actor) : undefined,
          report:
            admin || campus
              ? aggregateReport(campus ? verified.filter((i) => i.donorUserId === actor) : verified)
              : undefined,
          accounts: admin ? accounts : [],
          slots:
            staff || campus
              ? slots.map((slot) => ({
                  ...slot,
                  collectorName: staff
                    ? accounts.find((a) => a.id === slot.collectorId)?.name
                    : undefined,
                  availablePlaces:
                    5 -
                    bookings.filter((b) => b.slotId === slot.id && b.status !== 'CANCELLED').length,
                }))
              : [],
          bookings: bookings.filter(
            (b) =>
              admin ||
              (col && slots.some((x) => x.id === b.slotId && x.collectorId === actor)) ||
              (campus && b.visitor === actor),
          ),
          tickets: tickets.filter(
            (t) =>
              admin ||
              (col && find(slots, t.slotId).collectorId === actor) ||
              (campus && t.visitor === actor),
          ).map((t) => col && t.donorUserId ? {
            ...t, visitorAccountCode: accounts.find((a) => a.id === t.donorUserId)?.accountCode,
          } : t),
          items: ownItems,
          handovers: handovers
            .filter(
              (h) =>
                admin ||
                (col && h.origin !== 'ADMIN_REASSIGN' && h.collectorId === actor) ||
                (tech && h.assignedTechId === actor && h.status !== 'CANCELLED'),
            )
            .map((h) => ({
              ...h,
              collectorAccountCode: accounts.find((a) => a.id === h.collectorId)?.accountCode,
              ...(col ? { assignedTechName: accounts.find((a) => a.id === h.assignedTechId)?.name } : {}),
              assignedTechAccountCode: accounts.find((a) => a.id === h.assignedTechId)?.accountCode,
            }))
            .map((h) =>
              tech && h.status === 'CONFIRMED'
                ? {
                    ...h,
                    itemCount: h.items.length,
                    items: h.items.filter((id) => ownItems.some((i) => i.id === id)),
                  }
                : h,
            ),
          batches: db.batches.filter((b) => admin || (tech && b.techId === actor)).map((b) => ({
            ...b,
            confirmedAt: b.status === 'PENDING_ADMIN' ? null : b.confirmedAt ??
              db.auditLogs.find((l) => l.action === 'BATCH_CONFIRMED' && l.ref === b.id)?.at,
          })),
          rewards: db.rewards.filter((r) => admin || (campus && r.isActive)),
          vouchers: db.vouchers.filter((v) => admin || v.userId === actor),
          opsLedger: db.opsLedger.filter((l) => admin || l.userId === actor),
          auditLogs: db.auditLogs.filter(
            (l) =>
              admin ||
              (me!.status !== 'DEACTIVATED' &&
                (tech
                  ? ownItems.some((i) => i.id === l.ref)
                  : me!.role !== 'TECHNICIAN' && l.beneficiary === actor)),
          ),
          settings: admin || tech ? s : { ...s, recyclers: [] },
          notifications: db.notifications.filter(
            (n) => me!.status !== 'DEACTIVATED' && n.userId === actor,
          ),
          payouts: db.payouts.filter((p) => admin || p.userId === actor),
          rejections: db.rejections.filter(
            (r) => admin || (col && r.collectorId === actor) || (campus && r.donorUserId === actor),
          ),
          leaderboard: campus
            ? accounts
                .filter((a) => a.role === 'CAMPUS_USER' && a.verified)
                .map((a) => ({
                  name: a.name,
                  points: a.ecoPoints,
                  mine: a.id === actor,
                  monthly: db.auditLogs
                    .filter(
                      (l) =>
                        l.beneficiary === a.id &&
                        l.action === 'ECO_POINTS_AWARDED' &&
                        iso(Date.parse(l.at) + 8 * hour).slice(0, 7) ===
                          iso(now + 8 * hour).slice(0, 7),
                    )
                    .reduce((n, l) => n + (l.delta ?? 0), 0),
                  recycledKg:
                    verified
                      .filter((i) => i.donorUserId === a.id && i.status === 'RECYCLED')
                      .reduce((n, i) => n + units(i.actualWeightKg!), 0) / 100,
                }))
                .sort((a, b) => b.points - a.points)
            : [],
          code: col && live()?.collectorId === actor ? boothCode() : '',
        })
      },
      read(input) {
        validateNotificationRead(input)
        db.notifications.forEach((n) => {
          if (n.userId === actor && (input?.id === undefined || n.id === input.id)) n.read = true
        })
      },
    },
    campus: {
      updateProfile({ name }) {
        valid(name.trim(), 'Enter your full name.')
        me!.name = name.trim()
        log('PROFILE_UPDATED', actor)
      },
      book({ slotId, items, ownershipConfirmed }) {
        valid(
          ownershipConfirmed === true &&
            Array.isArray(items) &&
            items.length >= 1 &&
            items.length <= 5,
        )
        check(
          !bookings.some((b) => b.visitor === actor && b.status === 'CONFIRMED') &&
            !tickets.some((t) => t.visitor === actor && active(t)),
          'Already booked.',
        )
        const b: Booking = {
          id: id('BKG-' + iso(now + 8 * hour).slice(0, 4)),
          visitor: actor,
          slotId,
          status: 'CONFIRMED',
          number: bookingNumber(slotId),
          items: items.map((d) => ({
            ...device(d),
            id: id('DEC'),
            status: 'PENDING',
          })),
        }
        bookings.push(b)
        notify(actor, 'BOOKING_CONFIRMED', b.id, 'Booking confirmed · ' + b.id)
        return b
      },
      reschedule({ id, slotId }) {
        const b = find(bookings, id)
        const old = find(slots, b.slotId)
        check(
          b.visitor === actor &&
            b.status === 'CONFIRMED' &&
            !tickets.some((t) => t.visitor === actor && active(t)) &&
            old.id !== slotId &&
            Date.parse(old.week) === Date.parse(find(slots, slotId).week) &&
            beforeBookingCutoff(now, old.start),
        )
        b.number = bookingNumber(slotId)
        b.slotId = slotId
        notify(actor, 'BOOKING_RESCHEDULED', id, 'Booking rescheduled · ' + id)
        return b
      },
      cancel({ id, expectedLate }) {
        const b = find(bookings, id)
        check(
          b.visitor === actor &&
            b.status === 'CONFIRMED' &&
            !tickets.some((t) => t.bookingId === id && active(t)),
        )
        const late = !beforeBookingCutoff(now, find(slots, b.slotId).start)
        if (late !== expectedLate)
          throw new ApiError(409, 'Review the cancellation penalty.', 'CUTOFF_CHANGED')
        cancelBooking(b, late)
      },
      leaveQueue({ id }) {
        const t = find(tickets.filter(active), id)
        check(t.donorUserId === actor && t.status !== 'SERVING')
        if (t.bookingId) {
          const b = find(bookings, t.bookingId)
          cancelBooking(b, true)
        }
        t.deadline = null
        t.status = 'LEFT'
      },
      join: ({ code }) => project(join(actor, code)),
      optIn({ id }) {
        const b = find(bookings, id)
        check(
          b.visitor === actor &&
            b.status === 'NO_SHOW' &&
            live()?.id === b.slotId &&
            !tickets.some((t) => t.visitor === actor && t.slotId === b.slotId && !t.bookingId),
        )
        join(actor, '', false, false, true)
      },
      redeem({ id: key, expectedVersion, expectedCost, idempotencyKey }) {
        const request = JSON.stringify(['redeem', key, expectedVersion, expectedCost])
        const previous = replay(idempotencyKey, request)
        if (previous) return find(db.vouchers, previous)
        const r = find(db.rewards, key)
        check(
          r.version === expectedVersion && r.cost === expectedCost,
          'Reward changed. Review the current price.',
        )
        check(
          r.isActive && r.stock > 0 && me!.rewardPoints >= r.cost,
          'Insufficient reward points or stock.',
        )
        const ref = id('VCH', 5)
        const v = {
          id: ref,
          code: ref,
          rewardId: r.id,
          userId: actor,
          name: r.name,
          category: r.category,
          cost: r.cost,
          status: 'ACTIVE' as const,
          redeemedAt: at,
          expiresAt: iso(now + r.validityDays * day),
        }
        db.operations.push({ userId: actor, key: idempotencyKey, request, ref })
        r.version++
        r.stock--
        me!.rewardPoints -= r.cost
        db.vouchers.unshift(v)
        log('REWARD_POINTS_REDEEMED', ref, r.name, actor, -r.cost)
        return v
      },
    },
    collector: {
      uploadPendingPhoto({ formId, photo, expectedVersion }) {
        valid(validPhoto(photo))
        return writePhoto(formId, expectedVersion, photo)
      },
      getPendingPhoto({ formId }) {
        return pendingPhoto(formId)
      },
      clearPendingPhoto({ formId, expectedVersion }) {
        return writePhoto(formId, expectedVersion, null)
      },
      claim({ id }) {
        const x = find(slots, id)
        check(
          x.status === 'UNCLAIMED' &&
            Date.parse(x.week) === week + 7 * day &&
            now < Date.parse(x.week) - day,
        )
        assign(x, me!)
        log('SLOT_CLAIMED', id)
      },
      drop({ id, reason }) {
        const x = slotFor(id, 'CLAIMED')
        check(Date.parse(x.week) === week + 7 * day && now < Date.parse(x.week) - day)
        valid(reason?.trim())
        x.dropReason = reason.trim()
        x.status = 'PENDING_DROP'
        log('DROP_REQUESTED', id, x.dropReason)
        admins('DROP_REQUESTED', id, 'Drop requested · ' + id)
      },
      confirmOpening({ id }) {
        const x = slotFor(id, 'CLAIMED'),
          diff = Date.parse(x.start) - now
        check(
          diff > hour / 2 && diff <= 2 * hour,
          'Confirm between 120 and 30 minutes before opening.',
        )
        x.status = 'CONFIRMED'
      },
      open({ id }) {
        const x = find(slots, id),
          diff = now - Date.parse(x.start)
        check(
          x.collectorId === actor &&
            (x.status === 'CONFIRMED' || (x.status === 'CLAIMED' && x.emergencyReady)),
        )
        check(diff >= 0 && diff < hour / 4, 'Open from start time until before +15 minutes.')
        delete x.emergencyReady
        check(!slots.some((slot) => slot.status === 'OPEN' || slot.status === 'PAUSED'))
        x.status = 'OPEN'
        const priority = bookings
          .filter((b) => b.slotId === id && b.status === 'CONFIRMED')
          .sort((a, b) => a.number.localeCompare(b.number))
        for (const b of priority) {
          if (eligibleDonor(b.visitor)) join(b.visitor, '', false, false, true)
          else releaseVisits(b.visitor)
        }
      },
      call({ id }) {
        callNext(id)
      },
      completeVisitAndCallNext({ id }) {
        const t = ticket(id, 'SERVING')
        check(t.bookingId && live()?.id === t.slotId)
        finish(t)
        const next = tickets.find((x) => x.slotId === t.slotId && active(x))
        if (next) callNext(next.id)
      },
      pause({ id }) {
        const slot = slotFor(id, 'OPEN')
        slot.status = 'PAUSED'
        const t = tickets.find((t) => t.slotId === id && t.status === 'CALLED')
        if (t?.deadline) {
          t.remaining = Math.max(0, t.deadline - now)
          t.deadline = null
        }
      },
      resume({ id }) {
        const slot = slotFor(id, 'PAUSED')
        slot.status = 'OPEN'
        const t = tickets.find((t) => t.slotId === id && t.status === 'CALLED')
        if (t) t.deadline = now + t.remaining
      },
      skip({ id }) {
        const t = ticket(id)
        check(t.deadline && now >= t.deadline, 'Wait for the countdown.')
        t.skips++
        t.deadline = null
        t.remaining = 60000
        const guest = t.visitorType === 'NORMAL_GUEST'
        if (t.skips >= (t.visitorType === 'PRIORITY' ? 3 : guest ? 1 : 2)) {
          t.status = t.bookingId ? 'NO_SHOW' : 'EVICTED'
          if (t.bookingId) {
            const b = find(bookings, t.bookingId)
            b.status = 'NO_SHOW'
            strike(t.visitor, 'BOOKING_NO_SHOW', b.id)
          } else {
            t.cooldownUntil = iso(now + QUEUE_COOLDOWN_MS)
            if (!guest) strike(t.visitor, 'NORMAL_QUEUE_NO_SHOW', id)
          }
          return
        }
        t.status = 'SKIPPED'
        tickets.splice(tickets.indexOf(t), 1)
        const waiting = tickets.filter(active),
          n = waiting.findIndex((x) => !x.bookingId)
        if (t.bookingId && n !== -1) {
          let p = n + 1
          while (waiting[p]?.bookingId) p++
          tickets.splice(waiting[p] ? tickets.indexOf(waiting[p]) : tickets.length, 0, t)
        } else tickets.push(t)
      },
      serve({ id }) {
        const t = ticket(id)
        check(live()?.id === t.slotId)
        t.status = 'SERVING'
        t.deadline = null
      },
      direct({ visitor, override }) {
        valid(typeof visitor === 'string' && typeof override === 'boolean')
        check(live()?.collectorId === actor && !tickets.some(active), 'The queue must be empty.')
        if (visitor) {
          const matches = accounts.filter((a) =>
            isAccountCode(visitor) ? a.accountCode === visitor.trim().toUpperCase()
              : campusEmail(visitor) && a.email.toLowerCase() === visitor.trim().toLowerCase(),
          )
          check(matches.length <= 1, 'Multiple accounts match this identifier. Contact an admin.')
          const [a] = matches
          check(
            a && a.role === 'CAMPUS_USER' && a.status === 'ACTIVE' && a.verified,
            'Verified active campus account required.',
          )
          visitor = a.id
        }
        join(visitor || id('G'), '', true, override, false, !visitor)
      },
      accept({ id: key, declaration, device, expectedVersion }) {
        const t = ticket(key, 'SERVING')
        check(t.override || processed(t) < 5, 'Five items per visit.')
        const i: Item = {
          ...intake(device),
          slaEvaluated: false,
          slaOutcome: null,
          disposedAt: null,
          settledEcoPoints: 0,
          settledRewardPoints: 0,
          settledOpsPoints: 0,
          id: id('APC', 6),
          donorUserId: t.donorUserId,
          donorName: accounts.find((a) => a.id === t.donorUserId)?.name,
          collectorId: actor,
          ticketId: key,
          createdAt: at,
          status: 'RECEIVED',
          handoverId: null,
          ownerTechId: null,
          initialWeightKg: null,
          actualWeightKg: null,
          slaDueAt: null,
          dataWipeStatus: device.isHazardous ? 'EXEMPT' : 'PENDING',
          tracks: [],
          batchId: null,
          materials: null,
          activeRepairTrack: null,
          outcome: null,
        }
        writePhoto(declaration ?? key, expectedVersion, null, device.photo)
        resolve(t, declaration, i.id)
        items.push(i)
        find(slots, t.slotId).handoverRevision++
        log('COL-16', i.id, key)
        if (t.donorUserId) notify(t.donorUserId, 'ITEM_RECEIVED', i.id, 'Received · ' + i.id)
        return i
      },
      reject({ id: key, declaration, reason, notes, photo, expectedVersion }) {
        const t = ticket(key, 'SERVING')
        valid(
          rejectionReasons.includes(reason) &&
            typeof notes === 'string' &&
            notes.trim() &&
            validPhoto(photo),
          'Provide a reason, notes and photo.',
        )
        check(t.override || processed(t) < 5, 'Five items per visit.')
        const ref = id('REJ', 4)
        writePhoto(declaration ?? key, expectedVersion, null, photo)
        resolve(t, declaration, ref)
        db.rejections.push({
          id: ref,
          ticketId: key,
          collectorId: actor,
          visitorType: t.visitorType,
          entrySource: t.entrySource,
          donorUserId: t.donorUserId,
          createdAt: at,
          reason,
          notes,
          photo,
        })
        log('COL-15', ref, reason + ' · ' + notes)
      },
      missing({ id, declaration, expectedVersion }) {
        const t = ticket(id, 'SERVING')
        writePhoto(declaration, expectedVersion, null)
        resolve(t, declaration, 'MISSING')
        log('MISSING', declaration)
      },
      finish({ id }) {
        const t = ticket(id, 'SERVING')
        check(!t.bookingId)
        finish(t)
      },
      edit({ id, device, reason, expectedVersion }) {
        const i = find(items, id)
        check(i.collectorId === actor && i.status === 'RECEIVED')
        valid(reason.trim(), 'Explain the edit.')
        Object.assign(i, intake(device))
        writePhoto(id, expectedVersion, null, device.photo)
        i.dataWipeStatus = i.isHazardous ? 'EXEMPT' : 'PENDING'
        find(slots, itemSlot(i)).handoverRevision++
        log('INTAKE_EDITED', id, reason)
      },
      handover({ slotId, ids, placementConfirmed, expectedRevision }) {
        const slot = find(slots, slotId)
        valid(placementConfirmed === true, 'Confirm physical placement.')
        const ready = items.filter(
          (i) => i.collectorId === actor && i.status === 'RECEIVED' && itemSlot(i) === slotId,
        )
        check(
          slot.collectorId === actor &&
            slot.handoverRevision === expectedRevision &&
            sameIds(
              ids,
              ready.map((i) => i.id),
            ) &&
            ready.every((i) => !i.handoverId && !i.ownerTechId && !i.batchId),
          'The shift inventory changed. Review all received items.',
        )
        slot.handoverRevision++
        const a = techs().sort(
          (a, b) => workload(a) - workload(b) || latest(a) - latest(b) || a.id.localeCompare(b.id),
        )[0]
        check(a, 'No active technician.')
        const h = {
          id: id('HND'),
          origin: 'COLLECTOR' as const,
          slotId,
          collectorId: actor,
          assignedTechId: a.id,
          status: 'AWAITING' as const,
          items: ids,
          submittedAt: at,
          confirmedAt: null,
        }
        for (const i of ready) {
          i.status = 'HANDOVER_SUBMITTED'
          i.handoverId = h.id
          i.ownerTechId = a.id
        }
        handovers.push(h)
        notify(a.id, 'HANDOVER_AWAITING', h.id, 'Handover awaiting receipt · ' + h.id)
        log('HANDOVER_SUBMITTED', h.id)
        return h
      },
      cancelHandover({ id }) {
        const h = find(handovers, id)
        check(h.origin !== 'ADMIN_REASSIGN', 'Only Collector handovers can be cancelled.', 403)
        check(h.slotId && h.collectorId === actor && h.status === 'AWAITING')
        const rows = awaitingItems(h)
        h.status = 'CANCELLED'
        find(slots, h.slotId).handoverRevision++
        for (const i of rows) {
          i.status = 'RECEIVED'
          i.handoverId = null
          i.ownerTechId = null
        }
        log('HANDOVER_CANCELLED', id)
      },
    },
    tech: {
      receive({ id, reviewedIds }) {
        const h = find(handovers, id)
        check(
          h.assignedTechId === actor && sameIds(reviewedIds, h.items),
          'Review every handover item.',
        )
        const rows = awaitingItems(h)
        h.status = 'CONFIRMED'
        h.confirmedAt = at
        for (const i of rows) {
          i.ownerTechId = actor
          if (h.origin !== 'ADMIN_REASSIGN') {
            i.status = 'INSPECTING'
            i.initialWeightKg = i.actualWeightKg = null
          }
          if (editable(i)) i.slaDueAt = due(i)
        }
        if (h.origin !== 'ADMIN_REASSIGN' && h.collectorId) notify(h.collectorId, 'HANDOVER_CONFIRMED', id, 'Handover confirmed · ' + id)
        log('HANDOVER_CONFIRMED', id)
      },
      weigh({ id, kg }) {
        const i = owned(id)
        valid(positive(kg), 'Weight must be at least 0.01 kg.')
        check(
          (i.initialWeightKg === null) === (i.actualWeightKg === null),
          'Incomplete weight record.',
        )
        if (i.actualWeightKg !== null && units(i.actualWeightKg) === units(kg)) return
        if (i.initialWeightKg === null) {
          check(i.status === 'INSPECTING')
          i.initialWeightKg = units(kg) / 100
        } else log('WEIGHT_EDITED', id, i.actualWeightKg + ' → ' + units(kg) / 100)
        i.actualWeightKg = units(kg) / 100
      },
      repair({ id, track }) {
        const i = owned(id)
        check(
          !i.isHazardous &&
            i.actualWeightKg &&
            ['SOFTWARE', 'HARDWARE'].includes(track) &&
            i.activeRepairTrack !== track &&
            !i.tracks.includes(track),
          'Weigh first. Each repair track is available once.',
        )
        if (i.activeRepairTrack) i.tracks.push(i.activeRepairTrack)
        i.activeRepairTrack = track
        i.status = 'UNDER_REPAIR'
        log('REPAIR_STARTED', id, track)
      },
      wipe({ id, wipe }) {
        const i = owned(id)
        check(i.activeRepairTrack === 'SOFTWARE')
        valid(wiped(wipe))
        if (i.dataWipeStatus !== wipe) log('COMPLIANCE_UPDATED', id, wipe)
        i.dataWipeStatus = wipe
      },
      close({ id, recycle, wipe, berInspectionConfirmed, materials: m }) {
        valid(typeof recycle === 'boolean', 'Choose reuse or recycling.')
        const i = owned(id)
        check(i.initialWeightKg && i.actualWeightKg, 'Weigh the item first.')
        const repaired = i.status === 'UNDER_REPAIR'
        if (i.isHazardous) {
          valid(recycle && wipe === 'EXEMPT')
          i.dataWipeStatus = 'EXEMPT'
        } else {
          valid(wiped(wipe), 'Complete the data wipe check.')
          if (i.dataWipeStatus !== wipe) log('COMPLIANCE_UPDATED', id, wipe)
          i.dataWipeStatus = wipe
        }
        if (repaired && recycle)
          valid(berInspectionConfirmed === true, 'Confirm the BER inspection.')
        if (i.activeRepairTrack) i.tracks.push(i.activeRepairTrack)
        i.activeRepairTrack = null
        if (recycle) {
          check(m, 'Enter five material weights.', 422)
          valid(
            keys.every((k) => Object.prototype.hasOwnProperty.call(m, k) && precise(m[k])) &&
              keys.reduce((n, k) => n + units(m[k]), 0) === units(i.actualWeightKg),
            'Material total must equal actual weight.',
          )
          if (m.otherKg > 0)
            valid(
              m.otherNote?.trim() && m.otherNote.trim().length <= 120,
              'Describe Other in 1–120 characters.',
            )
          for (const k of keys) m[k] = units(m[k]) / 100
          i.materials = m
        } else valid(!m)
        i.outcome = recycle
          ? repaired
            ? 'BER_RECYCLE'
            : 'DIRECT_RECYCLE'
          : repaired
            ? 'REPAIRED_TO_REUSE'
            : 'DIRECT_REUSE'
        i.status = recycle ? 'AWAITING_BATCH' : 'REUSED'
        check(!i.slaEvaluated)
        Object.assign(i, settlement(i, s, at))
        if (i.slaOutcome === 'OVERDUE') log('SLA_EVALUATED', id, 'OVERDUE', actor, 0)
        else ops(me!, i.settledOpsPoints, id, 'TECH_DISPOSITION_REWARD')
        if (i.donorUserId !== null) {
          const a = find(accounts, i.donorUserId)
          check(a.role === 'CAMPUS_USER')
          const earned = i.settledEcoPoints
          a.ecoPoints += earned
          a.rewardPoints += earned
          log('ECO_POINTS_AWARDED', id, '', a.id, earned)
          notify(a.id, 'POINTS_AWARDED', id, '+' + earned + ' Eco-Points and Reward Points · ' + id)
        }
        log(i.outcome, id)
      },
      batch({ ids, recyclerId, recyclerName, handoverPhoto, reviewConfirmed }) {
        valid(
          Array.isArray(ids) &&
            ids.length &&
            new Set(ids).size === ids.length &&
            reviewConfirmed === true &&
            validPhoto(handoverPhoto),
          'Review items and handover evidence.',
        )
        const recycler = s.recyclers.find((r) => r.id === recyclerId)
        check(
          recycler?.isActive === true &&
            /^REC-\d{3}$/.test(recyclerId) &&
            typeof recycler.name === 'string' &&
            recycler.name.trim() &&
            recycler.name === recyclerName,
          'Select items, recycler and handover photo.',
        )
        const ref = id('RB')
        for (const key of ids) {
          const i = find(items, key)
          check(!i.batchId && validBatchItem(i, actor))
          i.batchId = ref
        }
        const b = {
          id: ref,
          version: 1,
          techId: actor,
          items: ids,
          submittedAt: at,
          recyclerId,
          ...batchTotals(items, ids, recycler),
          handoverPhoto,
          confirmedAt: null,
          status: 'PENDING_ADMIN' as const,
          receipt: { id: 'RCP-' + ref, stamp: 'PENDING_ADMIN' as const, createdAt: at },
        }
        db.batchChecks[b.id] = batchChecksum(b)
        lockedItems(b)
        db.batches.unshift(b)
        log('BATCH_SUBMITTED', ref)
        admins('BATCH_PENDING_ADMIN', ref, 'Confirm recycling · ' + ref)
        return b
      },
    },
    staff: {
      payout({ amount, idempotencyKey }) {
        const request = JSON.stringify(['payout', amount])
        const previous = replay(idempotencyKey, request)
        if (previous) return find(db.payouts, previous)
        valid(
          positive(amount) && units(amount) <= units(me!.opsPointsBalance ?? 0),
          'Enter an amount with up to two decimal places within your earned balance.',
        )
        const p = { id: id('PAY', 4), amount, userId: actor, status: 'PAID' as const, at }
        ops(me!, -amount, p.id, 'CASH_PAYOUT')
        db.operations.push({ userId: actor, key: idempotencyKey, request, ref: p.id })
        db.payouts.unshift(p)
        return p
      },
    },

    admin: {
      updateProfile(input) {
        valid(
          input &&
            Object.keys(input).every((key) => ['id', 'name', 'expectedName'].includes(key)) &&
            typeof input.id === 'string' && input.id.trim() &&
            typeof input.expectedName === 'string' &&
            typeof input.name === 'string',
        )
        const name = input.name.trim()
        valid(name && [...name].length <= 100 && !/\p{Cc}/u.test(input.name),
          'Enter a name of 1–100 characters without control characters.')
        const target = find(accounts, input.id)
        check(target.status === 'ACTIVE' || target.status === 'SUSPENDED',
          'This account cannot be edited.')
        if (target.name === name) return
        check(target.name === input.expectedName, 'The name changed. Review the latest profile.')
        const previous = target.name
        target.name = name
        log('ADMIN_PROFILE_UPDATED', target.id,
          `Name changed from ${JSON.stringify(previous)} to ${JSON.stringify(name)}`)
      },
      listReportExports() {
        return db.reportExports
      },
      createReportExport(input) {
        valid(input && Object.keys(input).every((key) => ['period', 'dateStart', 'dateEnd'].includes(key)))
        const { period, dateStart, dateEnd } = input
        valid(Object.keys(REPORT_PERIODS).includes(period))
        let summary
        try {
          if (period === 'ALL_TIME') {
            valid(dateStart === null && dateEnd === null, 'All-Time takes no date boundaries.')
            summary = buildValidatedReportSummary(items, db.batches, { period: 'All-Time' }, now)
          } else {
            check(typeof dateStart === 'string' && typeof dateEnd === 'string', 'Missing report dates.', 422)
            const start = rptParseYMD(dateStart)
            check(start && rptParseYMD(dateEnd) && dateStart <= dateEnd, 'Invalid MYT report date range.', 422)
            if (period === 'CUSTOM') {
              const bounds = getReportDataBounds(resolveVerifiedReportItems(items, db.batches), now)
              const error = validateCustomDateRange(dateStart, dateEnd, bounds)
              valid(!error, error ?? undefined)
            }
            summary = buildValidatedReportSummary(items, db.batches, {
              period: REPORT_PERIODS[period],
              year: start.getUTCFullYear(),
              month: start.getUTCMonth(),
              customStart: dateStart,
              customEnd: dateEnd,
            }, now)
            valid(summary.dateStart === dateStart && summary.dateEnd === dateEnd,
              'Report dates do not match the selected period.')
          }
        } catch (error) {
          if (error instanceof BatchSnapshotError) throw new ApiError(502, error.message)
          throw error
        }
        const record: ReportExportRecord = {
          id: id('RPT', 4),
          format: 'PDF',
          period,
          periodLabel: summary.periodLabel,
          dateStart,
          dateEnd,
          generatedAt: iso(now),
          requestedBy: { id: me!.id, name: me!.name },
          status: 'COMPLETED',
          snapshot: {
            report: summary.report,
            confirmedBatchesCount: summary.recycled.confirmedBatchesCount,
            dateDisplay: summary.dateDisplay,
            trend: summary.trend,
            trendGranularityLabel: summary.trendGranularityLabel,
          },
        }
        db.reportExports.unshift(record)
        return record
      },
      invite(input) {
        let { name, email, role } = input
        email = email.trim().toLowerCase()
        valid(
          name.trim() &&
            validEmail(email) &&
            ['COLLECTOR', 'TECHNICIAN', 'ADMIN'].includes(role),
        )
        const key = id(role[0])
        check(!identityTaken(key, email), 'Email already in use.')
        if (input.role === 'ADMIN') verifyAdminPasskey(input.passkey)
        const a = account(key, name, role, email, now, accountSequence())
        accounts.push(a)
        if (a.role === 'COLLECTOR') {
          ledger(a, 'INITIAL_STAKE', 75, a.id)
          log('INITIAL_STAKE', a.id, '', a.id, 75)
        }
        log('ACCOUNT_INVITED', a.id)
        return challenge(a, 'STAFF_INVITE')
      },
      account(input) {
        const { id, action } = input
        const reason = 'reason' in input ? input.reason : undefined
        const passkey = 'passkey' in input ? input.passkey : undefined
        valid(
          ['BAN', 'DEACTIVATE', 'UNSUSPEND', 'REACTIVATE', 'RESET_STAKE', 'RESEND_INVITE'].includes(
            action,
          ),
        )
        valid(reason === undefined || typeof reason === 'string')
        const a = find(accounts, id)
        if (action === 'DEACTIVATE' || action === 'BAN') {
          valid(reason?.trim(), 'Reason required.')
          verifyAdminPasskey(passkey)
        }
        if (action === 'RESEND_INVITE') {
          check(a.status === 'INVITED')
          log('ACCOUNT_RESEND_INVITE', id)
          return challenge(a, 'STAFF_INVITE')
        } else if (action === 'BAN') {
          check(a.role === 'CAMPUS_USER' && ['ACTIVE', 'SUSPENDED'].includes(a.status))
          a.status = 'BANNED'
          releaseVisits(id)
          a.strikesPaused = false
          a.strikesExpireAt = null
        } else if (action === 'UNSUSPEND') {
          valid(reason?.trim(), 'Reason required.')
          check(a.status === 'SUSPENDED' && a.role === 'CAMPUS_USER')
          a.status = 'ACTIVE'
          a.strikesPaused = false
          a.strikesExpireAt = iso(expiry(at))
          notify(id, 'ACCOUNT_UNSUSPENDED', id, 'Account unsuspended')
        } else {
          check(a.role !== 'CAMPUS_USER')
          if (action === 'RESET_STAKE') {
            valid(reason?.trim())
            check(a.role === 'COLLECTOR' && a.depositStakePts !== null && a.depositStakePts < 25)
            ledger(a, 'STAKE_ADMIN_RESET', 75 - a.depositStakePts, id)
            a.depositStakePts = 75
            notify(id, 'STAKE_RESET', id, 'Stake reset · 75')
          } else if (action === 'REACTIVATE') {
            check(a.status === 'DEACTIVATED')
            a.status = 'ACTIVE'
          } else {
            check(action === 'DEACTIVATE' && a.status === 'ACTIVE')
            if (a.role === 'ADMIN') {
              check(
                accounts.some(
                  (other) => other.id !== id && other.role === 'ADMIN' && other.status === 'ACTIVE',
                ),
                'Keep one active Admin.',
              )
            } else if (a.role === 'TECHNICIAN') {
              check(techs().length > 1, 'Keep one active technician.')
              check(!items.some((i) => i.ownerTechId === id && openItem(i)), 'Reassign open items.')
              check(
                !db.batches.some((b) => b.techId === id && b.status === 'PENDING_ADMIN'),
                'Confirm pending batches.',
              )
              check(
                !handovers.some((h) => h.assignedTechId === id && h.status === 'AWAITING') &&
                  !items.some((i) => i.ownerTechId === id && i.status === 'HANDOVER_SUBMITTED'),
                'Reassign awaiting handovers.',
              )
            } else {
              check(
                !slots.some((x) => x.collectorId === id && ['OPEN', 'PAUSED'].includes(x.status)),
                'Finish active shifts.',
              )
              check(
                !slots.some(
                  (x) =>
                    x.collectorId === id &&
                    ['CLAIMED', 'PENDING_DROP', 'CONFIRMED'].includes(x.status),
                ),
                'Resolve claimed duties.',
              )
              check(
                !items.some((i) => i.collectorId === id && i.status === 'RECEIVED'),
                'Submit received items.',
              )
              check(
                !handovers.some((h) => h.origin !== 'ADMIN_REASSIGN' && h.collectorId === id && h.status === 'AWAITING'),
                'Resolve awaiting handovers.',
              )
            }
            a.status = 'DEACTIVATED'
          }
        }
        log(
          action === 'RESET_STAKE'
            ? 'STAKE_RESET'
            : action === 'DEACTIVATE'
              ? 'ACCOUNT_DEACTIVATED'
              : action === 'REACTIVATE'
                ? 'ACCOUNT_REACTIVATED'
                : action === 'UNSUSPEND'
                  ? 'ACCOUNT_UNSUSPENDED'
                  : action === 'BAN'
                    ? 'ACCOUNT_BANNED'
                    : 'ACCOUNT_' + action,
          id,
          reason,
        )
      },
      schedule(input) {
        const { id, action } = input
        const collectorId = action === 'ASSIGN' ? input.collectorId : undefined
        const reason = 'reason' in input ? input.reason : undefined
        valid(['REJECT', 'CLOSE', 'ASSIGN', 'RELEASE'].includes(action))
        valid(reason === undefined || typeof reason === 'string')
        if (action === 'ASSIGN') valid(typeof collectorId === 'string' && collectorId.trim())
        const x = find(slots, id),
          previous = x.collectorId,
          locked = now >= Date.parse(x.week) - day
        check(
          (action === 'CLOSE' || now < Date.parse(x.start) + hour / 4) &&
            (!locked
              ? x.status === 'PENDING_DROP'
              : ['CLAIMED', 'CONFIRMED', 'TEMPORARILY_CLOSED'].includes(x.status)),
        )
        if (action === 'REJECT' || action === 'CLOSE') valid(reason?.trim(), 'Reason required.')
        if (action === 'CLOSE') {
          check(locked)
          if (x.status === 'TEMPORARILY_CLOSED' && x.missed) return
          check(x.status !== 'TEMPORARILY_CLOSED')
        }
        if (action === 'REJECT' && !locked) x.status = 'CLAIMED'
        else if (action === 'RELEASE' && !locked) {
          x.status = 'UNCLAIMED'
          x.collectorId = null
        } else if (action === 'CLOSE' && locked) closeSlot(x)
        else {
          check(action === 'ASSIGN')
          assign(x, find(accounts, collectorId))
          if (locked && now >= Date.parse(x.start) - hour / 2) x.emergencyReady = true
        }
        delete x.dropReason
        const event =
          action === 'REJECT'
            ? 'DROP_REJECTED'
            : action === 'RELEASE'
              ? 'DROP_APPROVED'
              : action === 'CLOSE'
                ? 'BOOTH_EMERGENCY_CLOSED'
                : 'SLOT_REASSIGNED'
        if (!locked && action === 'ASSIGN') log('DROP_APPROVED', id, previous ?? '')
        log(event, id, [collectorId, reason].filter(Boolean).join(' · '))
        if (previous) notify(previous, 'DROP_DECISION', id, event.replaceAll('_', ' ') + ' · ' + id)
        if (action === 'ASSIGN')
          notify(x.collectorId!, 'SLOT_ASSIGNED', id, 'Slot assigned · ' + id)
      },
      reassign({ ids, targetType, techId, reason }) {
        valid(
          ids.length > 0 &&
            new Set(ids).size === ids.length &&
            reason?.trim() &&
            ['ITEM', 'HANDOVER'].includes(targetType),
        )
        const target = find(techs(), techId)
        const note = reason.trim()
        const groups = new Map<string, Item[]>()
        const redirects: Handover[] = []
        for (const key of ids) {
          if (targetType === 'HANDOVER') {
            const h = find(handovers, key)
            check(h.assignedTechId !== techId)
            awaitingItems(h)
            redirects.push(h)
            continue
          }
          const i = find(items, key)
          check(
            i.ownerTechId && i.ownerTechId !== techId && openItem(i) && i.batchId === null &&
            (editable(i) ? !i.slaEvaluated : i.slaEvaluated) &&
            !handovers.some((h) => h.status === 'AWAITING' && h.items.includes(key)),
          )
          const group = groups.get(i.ownerTechId) ?? []
          group.push(i)
          groups.set(i.ownerTechId, group)
        }
        const detail = target.accountCode + ' · ' + note
        for (const h of redirects) {
          h.assignedTechId = techId
          if (h.origin === 'ADMIN_REASSIGN') h.reassignmentReason = note
          else for (const key of h.items) find(items, key).ownerTechId = techId
          log('ITEM_REASSIGNED', h.id, detail)
          notify(techId, 'HANDOVER_AWAITING', h.id, 'Handover reassigned · ' + h.id)
        }
        for (const [previous, rows] of groups) {
          const source = find(accounts, previous)
          const h: Handover = {
            id: id('HND'), origin: 'ADMIN_REASSIGN', status: 'AWAITING',
            // Mixed shifts retain their original provenance on each item.
            collectorId: null, slotId: null, assignedTechId: techId,
            sourceAccountCode: source.accountCode, sourceDisplayName: source.name,
            reassignmentReason: note, submittedAt: at, confirmedAt: null,
            items: rows.map((i) => i.id),
          }
          handovers.push(h)
          for (const i of rows) {
            i.ownerTechId = null
            if (editable(i)) i.slaDueAt = null
            log('ITEM_REASSIGNED', i.id, h.id + ' · ' + detail)
          }
          notify(techId, 'HANDOVER_AWAITING', h.id, 'Admin reassigned · ' + h.id)
        }
      },
      confirm({ id, expectedVersion, reviewedIds, reviewConfirmed }) {
        const b = find(db.batches, id)
        check(
          b.techId !== actor &&
            reviewConfirmed === true &&
            b.version === expectedVersion &&
            sameIds(reviewedIds, b.items),
          'Review the entire current batch.',
        )
        for (const i of lockedItems(b)) {
          i.status = 'RECYCLED'
          if (i.donorUserId) notify(i.donorUserId, 'ITEM_RECYCLED', i.id, 'Recycled · ' + i.id)
        }
        b.confirmedAt = at
        b.status = b.receipt.stamp = 'CONFIRMED'
        b.version++
        db.batchChecks[b.id] = batchChecksum(b)
        notify(b.techId, 'BATCH_CONFIRMED', id, 'Recycling batch confirmed · ' + id)
        log('BATCH_CONFIRMED', id)
      },
      saveReward({ reward: r }) {
        valid(
          r.name.trim() &&
            rewardCategories.includes(
              r.category,
            ) &&
            Number.isSafeInteger(r.validityDays) &&
            r.validityDays > 0 &&
            typeof r.isActive === 'boolean' &&
            Number.isSafeInteger(r.cost) &&
            r.cost > 0 &&
            Number.isSafeInteger(r.stock) &&
            r.stock >= 0,
        )
        if (r.id) {
          const current = find(db.rewards, r.id)
          check(current.version === r.version, 'Catalog entry changed. Refresh before editing.')
          Object.assign(current, r, { version: current.version + 1 })
          log('REWARD_UPDATED', r.id)
        } else {
          check(r.version === 0, 'New rewards must start at version zero.')
          const key = id('RWD', 4)
          db.rewards.push({ ...r, id: key, version: 1 })
          log('REWARD_CREATED', key)
        }
      },
      deleteReward({ id, expectedVersion }) {
        const reward = find(db.rewards, id)
        check(reward.version === expectedVersion, 'Catalog entry changed. Refresh before editing.')
        reward.version++
        reward.isActive = false
        log('REWARD_DEACTIVATED', id)
      },
      settings({ settings: v }) {
        valid(
          v && Number.isSafeInteger(v.version) && Number.isSafeInteger(v.version + 1),
          'Settings version required.',
        )
        if (v.version !== s.version)
          throw new ApiError(
            409,
            'Settings changed. Review the latest version.',
            'SETTINGS_VERSION_CONFLICT',
          )
        valid(
          Array.isArray(v.tech) &&
            v.tech.length === 3 &&
            v.eco &&
            !Array.isArray(v.eco) &&
            [v.eco.directReuse, v.eco.repairedToReuse, v.eco.recycled].every(
              (n) => Number.isSafeInteger(n) && n >= 1,
            ) &&
            !('cap' in v) &&
            !('guideSop' in v) &&
            v.first + 2 * v.extra <= 70 &&
            [
              v.collectorGraceDays,
              v.first,
              v.extra,
              v.stakeLoss,
              v.miss,
              v.normalHours,
              v.hazardHours,
              ...v.tech,
            ].every((n) => Number.isSafeInteger(n) && n >= 0) &&
            v.normalHours &&
            v.hazardHours &&
            Array.isArray(v.recyclers) &&
            new Set(v.recyclers.map((r) => r?.id)).size === v.recyclers.length &&
            v.recyclers.every(
              (r) =>
                r &&
                /^REC-\d{3}$/.test(r.id) &&
                typeof r.name === 'string' &&
                r.name.trim() &&
                typeof r.contact === 'string' &&
                r.contact.trim() &&
                typeof r.isActive === 'boolean',
            ) &&
            s.recyclers.every((r) => v.recyclers.some((x) => x.id === r.id)),
        )
        db.settings = { ...v, version: s.version + 1 }
        log('SETTINGS_UPDATED', 'system_settings')
      },
    },
  }
  return { handlers, tick, guard }
}
// Clock reads and writes must bypass the business transaction's tick and persist.
function clockStatus(): ClockStatus {
  const state = getDemoClockState()
  const demo = isDemoMode()
  return {
    now: iso(getVirtualNow()),
    isVirtual: state.enabled,
    offsetMs: state.enabled ? state.baseMs - state.startedAt : 0,
    allowRewind: demo,
    canReseed: demo,
  }
}

export async function mockJump({ target }: Parameters<ApcycleApi['clock']['jump']>[0], starts?: string[]) {
  const demo = isDemoMode()
  const now = getVirtualNow()
  let next: number
  if (target === 'SUN_LOCK') next = getUpcomingSundayLockMs()
  else if (target === 'SHIFT_OPEN') {
    const eligible = starts ?? loadDb(now).slots
      .filter((s) => ['CLAIMED', 'CONFIRMED', 'OPEN'].includes(s.status))
      .map((s) => s.start)
    // Only Demo Data can jump back to the start of a shift already in progress.
    next = getNextShiftOpenMs(demo ? eligible : eligible.filter((start) => Date.parse(start) > now))
  } else throw new ApiError(422, 'Invalid clock target.')
  if (!demo && next <= getVirtualNow()) throw new ApiError(422, 'Choose a future time.')
  setDemoTime(next)
  return clockStatus()
}

// Match the HTTP clock's offset-bearing ISO input, including calendar validity.
function validClockTarget(value: unknown): value is string {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(value) ||
      !Number.isFinite(Date.parse(value))) return false
  const date = value.slice(0, 10)
  return new Date(date).toISOString().startsWith(date) && Number(value.slice(11, 13)) < 24
}

const mockClock: ApcycleApi['clock'] = {
  status: async () => clockStatus(),
  shift: async (input) => {
    const deltaMs = input?.deltaMs
    if (!isDemoMode() && (!Number.isFinite(deltaMs) || deltaMs <= 0))
      throw new ApiError(422, 'Time must advance.')
    advanceDemoClock(deltaMs)
    return clockStatus()
  },
  set: async (input) => {
    const now = input?.now
    if (!isDemoMode() && (!validClockTarget(now) || Date.parse(now) < getVirtualNow()))
      throw new ApiError(422, 'Choose a future time.')
    setDemoTime(Date.parse(now))
    return clockStatus()
  },
  jump: mockJump,
  reset: async () => {
    const status = clockStatus()
    if (!status.allowRewind && status.offsetMs > 0)
      throw new ApiError(422, 'Cannot safely return to real time.')
    setDemoEnabled(false)
    return clockStatus()
  },
}

// Re-read inside the lock. A failing command never persists a partial mutation.
function bind(): ApcycleApi {
  let localQueue = Promise.resolve()
  const groups: Record<string, Record<string, unknown>> = {}
  for (const [group, methods] of Object.entries(httpApi)) {
    if (group === 'clock') continue
    const target = (groups[group] = {} as Record<string, unknown>)
    for (const method of Object.keys(methods))
      target[method] = async (input: unknown) => {
        const execute = async () => {
          const now = Date.now(),
            db = loadDb(now),
            ctx = service(db, now)
          ctx.tick()
          // Due jobs commit independently. A rejected command must not undo an overdue closure.
          const targetKey = activeDbKey()
          function persist() {
            const raw = JSON.stringify(db)
            if (localStorage.getItem(targetKey) === raw) return
            try {
              localStorage.setItem(targetKey, raw)
              const invalidations: import('./realtimeBus').RealtimeInvalidation[] = [
                { topic: 'dashboard' },
                { topic: 'guest' },
              ]
              for (const photo of Object.values(db.pendingPhotos))
                if (photo.updatedAt === iso(now))
                  invalidations.push({ topic: 'pending-photo', formId: photo.formId })
              publishMockInvalidation(invalidations)
            } catch (e) {
              if (e instanceof DOMException && e.name === 'QuotaExceededError')
                throw new ApiError(409, 'Browser storage is full. Try a smaller evidence photo.')
              throw e
            }
          }
          persist()
          ctx.guard(group, method)
          const fn = (
            ctx.handlers[group as keyof typeof ctx.handlers] as unknown as Record<
              string,
              (v: unknown) => unknown
            >
          )[method]
          const payload = structuredClone(input) as
            | { device?: Intake; photo?: string; handoverPhoto?: string }
            | undefined
          // Validate direct mock commands too, including simulated camera captures.
          const photo =
            group === 'collector' &&
            ['uploadPendingPhoto', 'reject', 'edit', 'accept'].includes(method)
              ? method === 'edit' || method === 'accept'
                ? payload?.device?.photo
                : payload?.photo
              : group === 'tech' && method === 'batch'
                ? payload?.handoverPhoto
                : undefined
          if (photo !== undefined && typeof createImageBitmap === 'function') {
            valid(validPhoto(photo), 'Invalid evidence photo.')
            const [header, body] = photo.split(',')
            const blob = new Blob([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], {
              type: header.slice(5, -7),
            })
            valid(await evidenceDataUrl(blob), 'Evidence photo could not be decoded.')
          }
          const result = await fn(payload)
          persist()
          return structuredClone(result)
        }
        if (globalThis.navigator?.locks) return navigator.locks.request(dbKey, execute)
        const result = localQueue.then(execute)
        localQueue = result.then(
          () => {},
          () => {},
        )
        return result
      }
  }
  groups.clock = { ...mockClock }
  return groups as unknown as ApcycleApi
}
export const mockApi = bind()
