import { httpApi } from './httpApi'
import {
  expiry,
  batchTotals,
  account,
  activeDbKey,
  dbKey,
  loadDb,
  roster,
  type Database,
} from '@/data/mockDb'
import { day, hour, iso, midnight, monday, units } from '@/lib/format'
import { validPhoto } from '@/lib/image'
import {
  categories,
  keys,
  type Account,
  type Device,
  type Intake,
  type Item,
  type Slot,
  type Ticket,
  type Booking,
  type UserRole,
  type DataWipeStatus,
} from '@/types'
import { ApiError, type ApcycleApi } from './contract'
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
const positive = (n: number) =>
  Number.isFinite(n) && n > 0 && Number.isSafeInteger(units(n)) && units(n) > 0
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
  const at = iso(now),
    week = monday(now),
    session = sessionStorage.getItem(dbKey) ?? localStorage.getItem(dbKey + '.remember')
  let actor = 'SYSTEM'
  function id(prefix: string, width = 3) {
    const rows: Record<string, { id: string }[]> = {
      LOG: db.auditLogs,
      HND: handovers,
      RB: db.batches,
      APC: items,
      REJ: db.rejections,
      PAY: db.payouts,
      VCH: db.vouchers,
      RWD: db.rewards,
    }
    const records =
      prefix === 'DEC'
        ? bookings.flatMap((b) => b.items)
        : prefix.startsWith('BKG-')
          ? bookings
          : rows[prefix]
    if (!records) return prefix + '-' + String(++db.serial).padStart(width, '0')
    const next =
      records.reduce(
        (n, r) =>
          r.id.startsWith(prefix + '-') ? Math.max(n, Number(r.id.slice(prefix.length + 1))) : n,
        0,
      ) + 1
    check(next < 10 ** width, 'Identifier range exhausted.')
    return prefix + '-' + String(next).padStart(width, '0')
  }
  const log = (action: string, ref: string, detail = '', beneficiary?: string, delta?: number) => {
    db.auditLogs.unshift({ id: id('LOG', 4), actor, action, ref, detail, beneficiary, delta, at })
  }
  const notify = (userId: string, message: string) => {
    if (userId.startsWith('G-')) return
    db.notifications.unshift({
      id: crypto.randomUUID(),
      title: message.split(' · ')[0],
      userId,
      message,
      at,
      read: false,
    })
  }
  function ledger(
    a: Account,
    type: Database['opsLedger'][number]['type'],
    amount: number,
    ref: string,
  ) {
    if (!amount) return
    const deduction = ['NO_SHOW_PENALTY', 'WEEKLY_MISS', 'PAYOUT'].includes(type)
    db.opsLedger.unshift({
      id: crypto.randomUUID(),
      userId: a.id,
      type,
      amount,
      ref,
      note: type,
      at,
      debitAccount: deduction ? 'STAFF_OPS_POINTS' : 'SYSTEM_OPS_POOL',
      creditAccount:
        type === 'PAYOUT' ? 'PAYOUT_DISBURSED' : deduction ? 'SYSTEM_OPS_POOL' : 'STAFF_OPS_POINTS',
    })
  }
  function ops(
    a: Account,
    n: number,
    ref: string,
    type: 'SHIFT_REWARD' | 'TECH_DISPOSITION' | 'PAYOUT',
  ) {
    a.opsPointsBalance += n
    ledger(a, type, Math.abs(n), ref)
    log(n < 0 ? 'OPS_POINTS_REDEEMED' : 'OPS_POINTS_AWARDED', ref, '', a.id, n)
    notify(a.id, (n > 0 ? '+' : '') + n + ' Ops Points · ' + ref)
  }
  function strike(visitor: string, reason: Account['strikes'][number]['reason'], ref: string) {
    const a = find(accounts, visitor)
    if (a.status === 'BANNED') return
    a.strikes.push({ id: crypto.randomUUID(), at, reason, ref })
    a.strikeCount = a.strikes.length
    a.strikesPaused = [3, 4].includes(a.strikeCount)
    a.strikesExpireAt = a.strikeCount < 3 ? iso(expiry(at)) : null
    if (a.strikesPaused) a.status = 'SUSPENDED'
    if (a.strikeCount >= 5) a.status = 'BANNED'
    log(reason, ref, visitor)
    notify(visitor, reason + ' · ' + ref)
  }
  function cancelBookings(slot: Slot) {
    for (const b of bookings.filter((b) => b.slotId === slot.id && b.status === 'CONFIRMED')) {
      b.status = 'CANCELLED'
      notify(
        b.visitor,
        'Atrium Booth A · ' + b.id + ' cancelled due to a roster change. No strike.',
      )
      log('EMAIL_4', b.id, b.visitor)
    }
  }
  function closeSlot(slot: Slot) {
    slot.status = 'TEMPORARILY_CLOSED'
    cancelBookings(slot)
  }
  function tick() {
    for (const a of accounts)
      if (
        a.status === 'ACTIVE' &&
        !a.strikesPaused &&
        a.strikesExpireAt &&
        a.strikesExpireAt <= at
      ) {
        a.strikes = []
        a.strikeCount = 0
        a.strikesExpireAt = null
      }
    for (const v of db.vouchers) if (v.expiresAt <= at) v.status = 'EXPIRED'
    const last = Math.max(...slots.map((x) => Date.parse(x.week)))
    for (let w = last + 7 * day; w <= week + 7 * day; w += 7 * day) slots.push(...roster(w))
    for (const slot of slots) {
      const start = Date.parse(slot.start),
        lock = Date.parse(slot.week) - day
      if (now >= lock - 60000 && slot.emptySlotsAtLock === undefined)
        slot.emptySlotsAtLock = slots.filter((x) => x.week === slot.week && !x.collectorId).length
      if (now < lock) continue
      if (slot.status === 'UNCLAIMED') closeSlot(slot)
      if (slot.status === 'PENDING_DROP') {
        slot.status = 'CLAIMED'
        delete slot.dropReason
      }
      if (
        (slot.status === 'CLAIMED' && now > start - hour / 2) ||
        (slot.status === 'CONFIRMED' && now > start + hour / 4)
      ) {
        const a = find(accounts, slot.collectorId!)
        slot.missed = true
        closeSlot(slot)
        const penalty = Math.min(a.depositStakePts!, s.stakeLoss)
        a.depositStakePts = a.depositStakePts! - penalty
        ledger(a, 'NO_SHOW_PENALTY', penalty, slot.id)
        log('SHIFT_MISSED', slot.id, a.id)
      }
      if (
        ['OPEN', 'PAUSED'].includes(slot.status) &&
        now >= start + 2 * hour &&
        !tickets.some((t) => t.slotId === slot.id && active(t))
      ) {
        slot.status = 'COMPLETED'
        const a = find(accounts, slot.collectorId!),
          worked = slots.filter(
            (x) => x.week === slot.week && x.status === 'COMPLETED' && x.collectorId === a.id,
          ).length
        if (worked <= s.cap) {
          const earned = worked === 1 ? s.first : s.extra
          const topUp = Math.min(75 - a.depositStakePts!, earned)
          a.depositStakePts = a.depositStakePts! + topUp
          ledger(a, 'STAKE_TOP_UP', topUp, slot.id)
          if (earned > topUp) ops(a, earned - topUp, slot.id, 'SHIFT_REWARD')
        }
        for (const b of bookings.filter(
          (b) =>
            b.slotId === slot.id &&
            b.status === 'CONFIRMED' &&
            !tickets.some((t) => t.bookingId === b.id && t.status === 'SERVING'),
        )) {
          b.status = 'NO_SHOW'
          strike(b.visitor, 'BOOKING_NO_SHOW', b.id)
        }
      }
    }
    for (const w of new Set(slots.map((x) => x.week))) {
      const end = Date.parse(w) + 7 * day - 60000
      if (now < end || db.settled.includes(w)) continue
      db.settled.push(w)
      if (!slots.some((x) => x.week === w && x.emptySlotsAtLock)) continue
      for (const a of accounts.filter(
        (a) =>
          a.role === 'COLLECTOR' &&
          a.status === 'ACTIVE' &&
          end - Date.parse(a.createdAt) >= s.collectorGraceDays * day,
      )) {
        const own = slots.filter((x) => x.collectorId === a.id)
        if (
          !own.some((x) => x.week === w && (x.missed || x.status === 'COMPLETED')) &&
          own.filter(
            (x) =>
              x.week < w &&
              Date.parse(x.week) >= Date.parse(w) - 28 * day &&
              x.status === 'COMPLETED',
          ).length < 3
        ) {
          const n = Math.min(s.miss, a.opsPointsBalance)
          a.opsPointsBalance -= n
          ledger(a, 'WEEKLY_MISS', n, w)
          log('EMPTY_SLOT_MISS', w, '', a.id, -n)
        }
      }
    }
  }
  const me = accounts.find((a) => a.id === session)
  function allowed(a?: Account) {
    return (
      a &&
      (a.status === 'ACTIVE' ||
        a.status === 'SUSPENDED' ||
        (a.status === 'DEACTIVATED' && ['TECHNICIAN', 'COLLECTOR'].includes(a.role)))
    )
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
    check(allowed(a), 'Account unavailable.', 403)
    sessionStorage.setItem(dbKey, a.id)
    if (remember) localStorage.setItem(dbKey + '.remember', a.id)
    return a
  }
  function challenge(a: Account) {
    const token = crypto.randomUUID().slice(0, 8)
    db.tokens[a.id] = { token, expires: iso(now + day) }
    if (!accounts.includes(a)) accounts.push(a)
    log('ACCOUNT_INVITED', a.id)
    return { email: a.email, demoToken: token }
  }
  function verify(email: string, token: string) {
    const a = accounts.find((a) => a.email === email.trim().toLowerCase())
    check(
      a &&
        a.status === 'INVITED' &&
        token &&
        db.tokens[a.id]?.token === token &&
        db.tokens[a.id].expires > at,
      'Invalid or expired code.',
      403,
    )
    delete db.tokens[a.id]
    a.status = 'ACTIVE'
    a.verified = true
    return a
  }
  const live = () => slots.find((x) => x.status === 'OPEN')
  const code = live()
    ? Math.floor(now / 45000)
        .toString(36)
        .slice(-4)
        .toUpperCase()
    : ''
  function browser() {
    let key = localStorage.getItem(dbKey + '.guest')
    if (!key) {
      key = 'G-' + crypto.randomUUID()
      localStorage.setItem(dbKey + '.guest', key)
    }
    return key
  }
  function join(visitor: string, input: string, direct = false, override = false, opt = false) {
    const slot = live()
    check(
      slot &&
        now < Date.parse(slot.start) + 2 * hour &&
        (direct || opt || code === input.trim().toUpperCase()),
      'Booth closed or code expired.',
    )
    check(
      !tickets.some(
        (t) => t.visitor === visitor && (active(t) || (t.cooldownUntil && t.cooldownUntil > at)),
      ),
      'Already queued or on a five-minute cooldown.',
    )
    const b = bookings.find(
      (b) => b.visitor === visitor && b.slotId === slot.id && b.status === 'CONFIRMED',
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
    const number =
      b?.number ??
      'Q' +
        String(1 + tickets.filter((t) => t.slotId === slot.id && !t.bookingId).length).padStart(
          3,
          '0',
        )
    check(number.length === 4, 'Queue number range exhausted.')
    const t: Ticket = {
      id: number,
      donorUserId: visitor.startsWith('G-') ? null : visitor,
      visitorType: b ? 'PRIORITY' : visitor.startsWith('G-') ? 'GUEST' : 'WALK_IN',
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
  function ticket(key: string, status: Ticket['status'] = 'CALLED') {
    const t = find(tickets.filter(active), key)
    check(t.status === status && find(slots, t.slotId).collectorId === actor)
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
    if (b.items.every((i) => i.status !== 'PENDING')) finish(t)
  }
  function workload(a: Account) {
    return (
      handovers.filter((h) => h.assignedTechId === a.id && h.status === 'AWAITING').length +
      items.filter((i) => i.ownerTechId === a.id && openItem(i)).length
    )
  }
  const latest = (a: Account) =>
    handovers
      .filter((h) => h.assignedTechId === a.id && h.confirmedAt)
      .map((h) => h.confirmedAt!)
      .sort()
      .pop() ?? ''
  const techs = () => accounts.filter((a) => a.role === 'TECHNICIAN' && a.status === 'ACTIVE')
  const due = (i: Item) => iso(now + (i.isHazardous ? s.hazardHours : s.normalHours) * hour)
  function owned(key: string) {
    const i = find(items, key)
    check(i.ownerTechId === actor && editable(i))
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
        (y) => y.week === x.week && y.collectorId === a.id && y.status !== 'TEMPORARILY_CLOSED',
      ).length < Math.min(s.cap, Math.floor(a.depositStakePts! / 25)),
      'Weekly stake limit reached.',
    )
    x.collectorId = a.id
    x.status = 'CLAIMED'
  }
  function bookingNumber(slotId: string) {
    const x = find(slots, slotId)
    check(
      now >= Date.parse(x.week) - day &&
        now < midnight(Date.parse(x.start)) &&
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
  const handlers: Sync<ApcycleApi> = {
    auth: {
      session: () => (me && allowed(me) ? me : null),
      recover({ email }) {
        email = email.trim().toLowerCase()
        const a = accounts.find((a) => a.email === email && a.verified)
        if (!a) return { email }
        const token = crypto.randomUUID().slice(0, 8)
        db.resets ??= {}
        db.resets[a.id] = { token, expires: iso(now + hour / 4) }
        return { email, demoToken: token }
      },
      async resetPassword({ email, token, password }) {
        const a = accounts.find((a) => a.email === email.trim().toLowerCase() && a.verified)
        const reset = a && db.resets?.[a.id]
        check(
          a && reset && reset.token === token && reset.expires > at,
          'Invalid or expired code.',
          403,
        )
        valid(password.length >= 8, 'Use at least eight characters.')
        db.credentials[a.id] = await encodePassword(password)
        delete db.resets[a.id]
      },
      async login({ identity, password, remember }) {
        const a = accounts.find((a) =>
          [a.id, a.accountCode, a.email].some(
            (v) => v.toLowerCase() === identity.trim().toLowerCase(),
          ),
        )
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
      async register({ id, name, email, password }) {
        id = id.trim().toUpperCase()
        email = email.trim().toLowerCase()
        valid(
          (id.startsWith('TP') ? /^TP\d{6}$/.test(id) : /^[A-Z]+\d+$/.test(id)) &&
            name.trim() &&
            /^[^@\s]+@(?:mail\.)?apu\.edu\.my$/.test(email) &&
            password.length >= 8,
          'Use an APU ID, APU email and at least eight password characters.',
        )
        check(!accounts.some((a) => a.id === id || a.email === email), 'Account exists.')
        db.credentials[id] = await encodePassword(password)
        return challenge(account(id, name, 'CAMPUS_USER', email, now, accounts.length + 1))
      },
      resendVerification({ email }) {
        const a = accounts.find((a) => a.email === email.trim().toLowerCase())
        check(a && a.role === 'CAMPUS_USER' && a.status === 'INVITED')
        return challenge(a)
      },
      verifyEmail({ email, token }) {
        const a = verify(email, token)
        check(a.role === 'CAMPUS_USER')
        return login(a)
      },
      async activate({ email, token, password }) {
        const a = verify(email, token)
        check(a.role !== 'CAMPUS_USER')
        valid(password.length >= 8, 'Use at least eight characters.')
        db.credentials[a.id] = await encodePassword(password)
        return login(a)
      },
    },
    guest: {
      join: ({ code }) => join(browser(), code),
      ticket: () =>
        tickets
          .slice()
          .reverse()
          .find((t) => t.visitor === browser() && !['COMPLETED', 'LEFT'].includes(t.status)) ??
        null,
      leave() {
        const t = tickets.find((t) => t.visitor === browser() && active(t))
        check(t && t.status !== 'SERVING')
        t.deadline = null
        t.status = 'LEFT'
      },
    },
    shared: {
      dashboard() {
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
              (i.ownerTechId === actor ||
                handovers.some((h) => h.id === i.handoverId && h.assignedTechId === actor))),
        )
        return {
          me: me!,
          demoAccounts: accounts
            .filter((a) => ['C01', 'C02', 'T01', 'T02', 'A01', 'TP068419'].includes(a.id))
            .map(({ id, name }) => ({ id, name })),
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
          ),
          items: campus
            ? ownItems.map((i) => ({
                ...i,
                batchId: null,
                ownerTechId: null,
                materials: null,
              }))
            : ownItems,
          handovers: handovers.filter(
            (h) =>
              admin || (col && h.collectorId === actor) || (tech && h.assignedTechId === actor),
          ),
          batches: db.batches.filter((b) => admin || (tech && b.techId === actor)),
          rewards: db.rewards.filter((r) => admin || (campus && r.isActive)),
          vouchers: db.vouchers.filter((v) => admin || v.userId === actor),
          opsLedger: db.opsLedger.filter((l) => admin || l.userId === actor),
          pendingPhoto: col ? (db.pendingPhotos[actor] ?? null) : undefined,
          auditLogs: db.auditLogs.filter((l) => admin || l.beneficiary === actor),
          settings: admin || tech ? s : { ...s, recyclers: [] },
          notifications: db.notifications.filter((n) => n.userId === actor),
          payouts: db.payouts.filter((p) => admin || p.userId === actor),
          rejections: db.rejections.filter((r) => admin || (col && r.collectorId === actor)),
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
                    items
                      .filter((i) => i.donorUserId === a.id && i.status === 'RECYCLED')
                      .reduce((n, i) => n + units(i.actualWeightKg!), 0) / 100,
                }))
                .sort((a, b) => b.points - a.points)
            : [],
          code: col && live()?.collectorId === actor ? code : '',
        }
      },
      read() {
        db.notifications.forEach((n) => {
          if (n.userId === actor) n.read = true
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
        const first = Number(id('DEC').slice(4))
        check(first + items.length <= 1000)
        valid(ownershipConfirmed === true && items.length >= 1 && items.length <= 5)
        check(
          !bookings.some((b) => b.visitor === actor && b.status === 'CONFIRMED'),
          'Already booked.',
        )
        const b: Booking = {
          id: id('BKG-' + iso(now + 8 * hour).slice(0, 4)),
          visitor: actor,
          slotId,
          status: 'CONFIRMED',
          number: bookingNumber(slotId),
          items: items.map((d, index) => ({
            ...device(d),
            id: 'DEC-' + String(first + index).padStart(3, '0'),
            status: 'PENDING',
          })),
        }
        bookings.push(b)
        notify(actor, 'Booking confirmed · ' + b.id)
        return b
      },
      reschedule({ id, slotId }) {
        const b = find(bookings, id)
        const old = find(slots, b.slotId)
        check(
          b.visitor === actor &&
            b.status === 'CONFIRMED' &&
            old.id !== slotId &&
            old.week === find(slots, slotId).week &&
            now < midnight(Date.parse(old.start)),
        )
        b.number = bookingNumber(slotId)
        b.slotId = slotId
        notify(actor, 'Booking rescheduled · ' + id)
        return b
      },
      cancel({ id }) {
        const b = find(bookings, id)
        check(
          b.visitor === actor &&
            b.status === 'CONFIRMED' &&
            !tickets.some((t) => t.bookingId === id && active(t)),
        )
        b.status = 'CANCELLED'
        if (now >= midnight(Date.parse(find(slots, b.slotId).start)))
          strike(actor, 'LATE_CANCELLATION', id)
        notify(actor, 'Booking cancelled · ' + id)
      },
      leaveQueue({ id }) {
        const t = find(tickets.filter(active), id)
        check(t.donorUserId === actor && t.status !== 'SERVING')
        if (t.bookingId) {
          const b = find(bookings, t.bookingId)
          b.status = 'CANCELLED'
          strike(actor, 'LATE_CANCELLATION', b.id)
        }
        t.deadline = null
        t.status = 'LEFT'
      },
      join: ({ code }) => join(actor, code),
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
      redeem({ id: key }) {
        const r = find(db.rewards, key)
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
        r.stock--
        me!.rewardPoints -= r.cost
        db.vouchers.unshift(v)
        log('REWARD_POINTS_REDEEMED', ref, r.name, actor, -r.cost)
        return v
      },
    },
    collector: {
      uploadPendingPhoto({ photo }) {
        valid(validPhoto(photo))
        db.pendingPhotos[actor] = { url: photo, updatedAt: at }
      },
      getPendingPhoto() {
        return db.pendingPhotos[actor] ?? null
      },
      clearPendingPhoto() {
        delete db.pendingPhotos[actor]
      },
      claim({ id }) {
        const x = find(slots, id)
        check(x.status === 'UNCLAIMED' && now < Date.parse(x.week) - day)
        assign(x, me!)
      },
      drop({ id, reason }) {
        const x = slotFor(id, 'CLAIMED')
        check(now < Date.parse(x.week) - day)
        valid(reason?.trim())
        x.dropReason = reason.trim()
        x.status = 'PENDING_DROP'
        notify('A01', 'Drop requested · ' + id)
      },
      confirmOpening({ id }) {
        const x = slotFor(id, 'CLAIMED'),
          diff = Date.parse(x.start) - now
        check(
          diff >= hour / 2 && diff <= 2 * hour,
          'Confirm between 120 and 30 minutes before opening.',
        )
        x.status = 'CONFIRMED'
      },
      open({ id }) {
        const x = slotFor(id, 'CONFIRMED'),
          diff = now - Date.parse(x.start)
        check(diff >= 0 && diff <= hour / 4, 'Open from start time through +15 minutes.')
        check(!slots.some((slot) => slot.status === 'OPEN' || slot.status === 'PAUSED'))
        x.status = 'OPEN'
        const priority = bookings
          .filter((b) => b.slotId === id && b.status === 'CONFIRMED')
          .sort((a, b) => a.number.localeCompare(b.number))
        for (const b of priority) join(b.visitor, '', false, false, true)
      },
      call({ id }) {
        const t = find(tickets.filter(active), id)
        check(['WAITING', 'SKIPPED'].includes(t.status) && live()?.collectorId === actor)
        check(
          live()?.id === t.slotId &&
            tickets.find(active) === t &&
            !tickets.some((x) => ['CALLED', 'SERVING'].includes(x.status)),
        )
        t.status = 'CALLED'
        t.deadline = now + 60000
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
        const guest = t.visitor.startsWith('G-')
        if (t.skips >= (t.bookingId ? 3 : guest ? 1 : 2)) {
          t.status = t.bookingId ? 'NO_SHOW' : 'EVICTED'
          if (t.bookingId) {
            const b = find(bookings, t.bookingId)
            b.status = 'NO_SHOW'
            strike(t.visitor, 'BOOKING_NO_SHOW', b.id)
          } else {
            t.cooldownUntil = iso(now + 300000)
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
        check(live()?.collectorId === actor && !tickets.some(active), 'The queue must be empty.')
        if (visitor) {
          const a = accounts.find((a) => a.campusId === visitor.trim().toUpperCase())
          check(
            a && a.role === 'CAMPUS_USER' && a.status === 'ACTIVE' && a.verified,
            'Verified active campus account required.',
          )
          visitor = a.id
        }
        join(visitor || id('G'), '', true, override)
      },
      accept({ id: key, declaration, device }) {
        const t = ticket(key, 'SERVING')
        check(
          t.override ||
            items.filter((i) => i.ticketId === key && i.createdAt >= find(slots, t.slotId).start)
              .length < 5,
          'Five accepted items per visit.',
        )
        const i: Item = {
          ...intake(device),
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
        resolve(t, declaration, i.id)
        items.push(i)
        log('COL-16', i.id, key)
        notify(t.visitor, 'Received · ' + i.id)
        return i
      },
      reject({ id: key, declaration, reason, notes, photo }) {
        const t = ticket(key, 'SERVING')
        valid(
          [
            'Household plastic / packaging',
            'Cardboard / paper box',
            'General household trash',
            'Non-electronic glass / metal',
            'Liquid / chemical container',
            'Other non-e-waste',
          ].includes(reason) &&
            notes.trim() &&
            validPhoto(photo),
          'Provide a reason, notes and photo.',
        )
        const ref = id('REJ', 4)
        resolve(t, declaration, ref)
        db.rejections.push({
          id: ref,
          ticketId: key,
          collectorId: actor,
          visitorType: t.visitorType,
          donorUserId: t.donorUserId,
          createdAt: at,
          reason,
          notes,
          photo,
        })
        log('COL-15', ref, reason + ' · ' + notes)
      },
      missing({ id, declaration }) {
        resolve(ticket(id, 'SERVING'), declaration, 'MISSING')
        log('MISSING', declaration)
      },
      finish({ id }) {
        finish(ticket(id, 'SERVING'))
      },
      edit({ id, device, reason }) {
        const i = find(items, id)
        check(i.collectorId === actor && i.status === 'RECEIVED')
        valid(reason.trim(), 'Explain the edit.')
        Object.assign(i, intake(device))
        i.dataWipeStatus = i.isHazardous ? 'EXEMPT' : 'PENDING'
        log('INTAKE_EDITED', id, reason)
      },
      handover({ ids }) {
        valid(ids.length && new Set(ids).size === ids.length)
        const a = techs().sort(
          (a, b) =>
            workload(a) - workload(b) ||
            latest(a).localeCompare(latest(b)) ||
            a.id.localeCompare(b.id),
        )[0]
        check(a, 'No active technician.')
        const h = {
          id: id('HND'),
          collectorId: actor,
          assignedTechId: a.id,
          status: 'AWAITING' as const,
          items: ids,
          submittedAt: at,
          confirmedAt: null,
        }
        for (const key of ids) {
          const i = find(items, key)
          check(i.collectorId === actor && i.status === 'RECEIVED')
          i.status = 'HANDOVER_SUBMITTED'
          i.handoverId = h.id
        }
        handovers.push(h)
        notify(a.id, 'Handover awaiting receipt · ' + h.id)
        log('HANDOVER_SUBMITTED', h.id)
        return h
      },
      cancelHandover({ id }) {
        const h = find(handovers, id)
        check(h.collectorId === actor && h.status === 'AWAITING')
        h.status = 'CANCELLED'
        for (const key of h.items) {
          const i = find(items, key)
          i.status = 'RECEIVED'
          i.handoverId = null
          i.ownerTechId = null
        }
        log('HANDOVER_CANCELLED', id)
      },
    },
    tech: {
      receive({ id }) {
        const h = find(handovers, id)
        check(h.assignedTechId === actor && h.status === 'AWAITING')
        h.status = 'CONFIRMED'
        h.confirmedAt = at
        for (const key of h.items) {
          const i = find(items, key)
          check(i.handoverId === id && i.status === 'HANDOVER_SUBMITTED')
          i.status = 'INSPECTING'
          i.ownerTechId = actor
          i.slaDueAt = due(i)
          i.initialWeightKg = i.actualWeightKg = null
        }
        log('HANDOVER_CONFIRMED', id)
      },
      weigh({ id, kg }) {
        const i = owned(id)
        valid(positive(kg), 'Weight must be at least 0.01 kg.')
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
        const i = owned(id)
        check(i.actualWeightKg, 'Weigh the item first.')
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
            keys.every((k) => Number.isFinite(m[k]) && m[k] >= 0) &&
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
        const index = recycle ? 2 : repaired ? 0 : 1
        if (at <= i.slaDueAt!) ops(me!, s.tech[index], id, 'TECH_DISPOSITION')
        if (i.donorUserId !== null) {
          const a = find(accounts, i.donorUserId)
          check(a.role === 'CAMPUS_USER')
          const rate = s.eco[recycle ? 2 : repaired ? 1 : 0]
          const earned = Math.max(1, Math.round(i.actualWeightKg * rate))
          a.ecoPoints += earned
          a.rewardPoints += earned
          log('ECO_POINTS_AWARDED', id, '', a.id, earned)
          notify(a.id, '+' + earned + ' Eco-Points and Reward Points · ' + id)
        }
        log(i.outcome, id)
      },
      batch({ ids, recyclerId, handoverPhoto }) {
        valid(
          ids.length &&
            new Set(ids).size === ids.length &&
            s.recyclers.some((r) => r.id === recyclerId && r.isActive) &&
            validPhoto(handoverPhoto),
          'Select items, recycler and handover photo.',
        )
        const ref = id('RB')
        for (const key of ids) {
          const i = find(items, key)
          check(i.status === 'AWAITING_BATCH' && !i.batchId && i.ownerTechId === actor)
          i.batchId = ref
        }
        const b = {
          id: ref,
          techId: actor,
          items: ids,
          recyclerId,
          ...batchTotals(items, ids, find(s.recyclers, recyclerId)),
          handoverPhoto,
          status: 'PENDING_ADMIN' as const,
          receipt: { id: 'RCP-' + ref, stamp: 'PENDING_ADMIN' as const, createdAt: at },
        }
        db.batches.unshift(b)
        log('BATCH_SUBMITTED', ref)
        notify('A01', 'Confirm recycling · ' + ref)
        return b
      },
    },
    staff: {
      payout({ amount }) {
        valid(
          Number.isSafeInteger(amount) && amount > 0 && amount <= me!.opsPointsBalance,
          'Enter a whole amount within your earned balance.',
        )
        const p = { id: id('PAY', 4), amount, userId: actor, status: 'PAID' as const, at }
        ops(me!, -amount, p.id, 'PAYOUT')
        db.payouts.unshift(p)
        return p
      },
    },

    admin: {
      invite({ name, email, role }) {
        email = email.trim().toLowerCase()
        valid(
          name.trim() &&
            /^\S+@\S+\.\S+$/.test(email) &&
            ['COLLECTOR', 'TECHNICIAN', 'ADMIN'].includes(role),
        )
        check(!accounts.some((a) => a.email === email), 'Email already in use.')
        return challenge(account(id(role[0]), name, role, email, now, accounts.length + 1))
      },
      account({ id, action, reason, passkey }) {
        const a = find(accounts, id)
        if (action === 'DEACTIVATE' || action === 'BAN') {
          valid(reason?.trim(), 'Reason required.')
          const attempts = (db.passkeyAttempts[actor] ??= { failures: 0, lockedUntil: 0 })
          check(now >= attempts.lockedUntil, 'Passkey locked.', 403)
          if (passkey !== (import.meta.env.VITE_MOCK_ADMIN_PASSKEY || 'APCycle-Demo-2026')) {
            if (++attempts.failures >= 5) {
              attempts.lockedUntil = now + hour / 2
              attempts.failures = 0
            }
            // Persist only the failed attempt, without committing a failed command.
            const saved = loadDb(now)
            saved.passkeyAttempts[actor] = attempts
            localStorage.setItem(activeDbKey(), JSON.stringify(saved))
            throw new ApiError(403, 'Invalid passkey.')
          }
          delete db.passkeyAttempts[actor]
        }
        if (action === 'RESEND_INVITE') {
          check(a.status === 'INVITED' && a.role !== 'CAMPUS_USER')
          challenge(a)
        } else if (action === 'BAN') {
          check(a.role === 'CAMPUS_USER' && ['ACTIVE', 'SUSPENDED'].includes(a.status))
          a.status = 'BANNED'
          a.strikesPaused = false
          a.strikesExpireAt = null
        } else if (action === 'UNSUSPEND') {
          check(a.status === 'SUSPENDED' && a.role === 'CAMPUS_USER')
          a.status = 'ACTIVE'
          a.strikesPaused = false
          a.strikesExpireAt = iso(expiry(at))
          notify(id, 'Account unsuspended')
        } else {
          check(['TECHNICIAN', 'COLLECTOR'].includes(a.role))
          if (action === 'RESET_STAKE') {
            valid(reason?.trim())
            check(a.role === 'COLLECTOR' && a.depositStakePts !== null && a.depositStakePts < 25)
            ledger(a, 'STAKE_RESET', 75 - a.depositStakePts, id)
            a.depositStakePts = 75
            notify(id, 'Stake reset · 75')
          } else if (action === 'REACTIVATE') {
            check(a.status === 'DEACTIVATED')
            a.status = 'ACTIVE'
          } else {
            check(action === 'DEACTIVATE' && a.status === 'ACTIVE')
            if (a.role === 'TECHNICIAN') {
              check(techs().length > 1, 'Keep one active technician.')
              check(!items.some((i) => i.ownerTechId === id && openItem(i)), 'Reassign open items.')
              check(
                !db.batches.some((b) => b.techId === id && b.status === 'PENDING_ADMIN'),
                'Confirm pending batches.',
              )
              check(
                !handovers.some((h) => h.assignedTechId === id && h.status === 'AWAITING'),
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
                !handovers.some((h) => h.collectorId === id && h.status === 'AWAITING'),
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
                : 'ACCOUNT_' + action,
          id,
          reason,
        )
      },
      schedule({ id, action, collectorId, reason }) {
        const x = find(slots, id),
          locked = now >= Date.parse(x.week) - day
        check(
          at < x.start &&
            (!locked
              ? x.status === 'PENDING_DROP'
              : ['CLAIMED', 'CONFIRMED', 'TEMPORARILY_CLOSED'].includes(x.status)),
        )
        if (action === 'REJECT' || action === 'CLOSE') valid(reason?.trim(), 'Reason required.')
        if (action === 'REJECT' && !locked) x.status = 'CLAIMED'
        else if (action === 'RELEASE' && !locked) {
          x.status = 'UNCLAIMED'
          x.collectorId = null
        } else if (action === 'CLOSE' && locked) closeSlot(x)
        else {
          check(action === 'ASSIGN')
          assign(x, find(accounts, collectorId))
          if (locked) {
            if (Date.parse(x.start) - now < hour / 2) x.status = 'CONFIRMED'
          }
        }
        delete x.dropReason
        log('SCHEDULE_' + action, id, [collectorId, reason].filter(Boolean).join(' · '))
      },
      reassign({ ids, targetType, techId, reason }) {
        valid(
          ids.length > 0 &&
            new Set(ids).size === ids.length &&
            reason?.trim() &&
            ['ITEM', 'HANDOVER'].includes(targetType),
        )
        find(techs(), techId)
        for (const id of ids) {
          if (targetType === 'HANDOVER') {
            const h = find(handovers, id)
            check(h.status === 'AWAITING' && h.assignedTechId !== techId)
            h.assignedTechId = techId
            for (const key of h.items) find(items, key).ownerTechId = techId
          } else {
            const i = find(items, id)
            check(i.ownerTechId !== techId && openItem(i) && !i.batchId)
            i.ownerTechId = techId
            if (editable(i)) i.slaDueAt = due(i)
          }
          log('ITEM_REASSIGNED', id, techId + ' · ' + reason)
          notify(techId, 'Assigned · ' + id)
        }
      },
      confirm({ id }) {
        const b = find(db.batches, id)
        check(b.techId !== actor && b.status === 'PENDING_ADMIN')
        for (const key of b.items) {
          const i = find(items, key)
          check(i.batchId === id && i.status === 'AWAITING_BATCH')
          i.status = 'RECYCLED'
          if (i.donorUserId) notify(i.donorUserId, 'Recycled · ' + i.id)
        }
        b.status = b.receipt.stamp = 'CONFIRMED'
        log('BATCH_CONFIRMED', id)
      },
      saveReward({ reward: r }) {
        valid(
          r.name.trim() &&
            ['Cafeteria Voucher', 'Bookshop Voucher', 'Workshop Pass', 'Digital Voucher'].includes(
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
        if (r.id) Object.assign(find(db.rewards, r.id), r)
        else db.rewards.push({ ...r, id: id('RWD', 4) })
      },
      deleteReward({ id }) {
        find(db.rewards, id).isActive = false
        log('REWARD_DEACTIVATED', id)
      },
      settings({ settings: v }) {
        valid(
          v.tech.length === 3 &&
            v.eco.length === 3 &&
            [
              v.collectorGraceDays,
              v.first,
              v.extra,
              v.cap,
              v.stakeLoss,
              v.miss,
              v.normalHours,
              v.hazardHours,
              ...v.tech,
              ...v.eco,
            ].every((n) => Number.isSafeInteger(n) && n >= 0) &&
            v.normalHours &&
            v.hazardHours &&
            v.cap >= 1 &&
            v.cap <= 3 &&
            Array.isArray(v.recyclers) &&
            new Set(v.recyclers.map((r) => r.id)).size === v.recyclers.length &&
            v.recyclers.every(
              (r) => /^REC-\d{3}$/.test(r.id) && r.name.trim() && typeof r.isActive === 'boolean',
            ) &&
            s.recyclers.every((r) => v.recyclers.some((x) => x.id === r.id)),
        )
        db.settings = v
        log('SETTINGS_UPDATED', 'system_settings')
      },
    },
  }
  return { handlers, tick, guard }
}
// Re-read inside the lock. A failing command never persists a partial mutation.
function bind(): ApcycleApi {
  const groups: Record<string, Record<string, unknown>> = {}
  for (const [group, methods] of Object.entries(httpApi)) {
    const target = (groups[group] = {} as Record<string, unknown>)
    for (const method of Object.keys(methods))
      target[method] = async (input: unknown) => {
        const execute = async () => {
          const now = Date.now(),
            db = loadDb(now),
            ctx = service(db, now)
          ctx.tick()
          ctx.guard(group, method)
          const fn = (
            ctx.handlers[group as keyof ApcycleApi] as unknown as Record<
              string,
              (v: unknown) => unknown
            >
          )[method]
          const result = await fn(structuredClone(input))
          const raw = JSON.stringify(db)
          const targetKey = activeDbKey()
          if (localStorage.getItem(targetKey) !== raw) {
            try {
              localStorage.setItem(targetKey, raw)
            } catch (e) {
              if (e instanceof DOMException && e.name === 'QuotaExceededError')
                throw new ApiError(409, 'Browser storage is full. Try a smaller evidence photo.')
              throw e
            }
          }
          return structuredClone(result)
        }
        return globalThis.navigator?.locks ? navigator.locks.request(dbKey, execute) : execute()
      }
  }
  return groups as unknown as ApcycleApi
}
export const mockApi = bind()
